"""初芽 · 看路。纯合成路标分类，独立于走格子的策略和个人数据。

python -I -B -S look.py --cpu          # CPU 参考，所有平台
python -I -B -S look.py --gpu          # 另在 Windows NVIDIA GPU 运行同一批图片
附加 --json 可得逐组混淆矩阵和核对摘要。脚本只向标准输出报告结果。

每一类只有一种原画，分组检验的是同一原画对扰动的耐受度。
这不能说明它会识别新画风、实拍照片，或已经学会根据路标走路。
"""
import argparse
import ctypes as C
import hashlib
import json
import os
import struct
import sys
from contextlib import ExitStack
from random import Random

LABELS = ("right", "down", "left", "up", "stone")  # 前四类与 grow.py 的动作相同
SIDE = 16
PIXELS = SIDE * SIDE
SEED = 20261229
TEST_SEED = SEED + 100  # 试验九位置模板后另取随机流，不复用调试样本
POSES = 9
EXPOSURES = 10
N_TRAIN = POSES * EXPOSURES
N_TEST = 80   # 每组每类
# 名称、平移半径（切比雪夫距离）、前景亮度增量范围、像素抖动幅度、明暗翻转概率
TRAIN = ("train", 1, (145, 180), 4, .02)
GROUPS = (
    ("clean",  0, (155, 195),  2, .00),
    ("dim",    0, ( 38,  65),  4, .00),
    ("noise",  0, (150, 190),  5, .12),
    ("shift",  1, (150, 190),  5, .00),
    ("stress", 2, ( 38,  65), 12, .15),
)
ROW = struct.Struct("<6I")  # 每张图的 5 个整数距离、预测类别；小端
MAX_BATCH = 3072
BLOCK = 128


def glyphs():
    # 16x16 黑底，右箭头由矩形杆和三角形头组成，顺时针旋转三次。
    arrow = {(x, y) for x in range(2, 9) for y in range(6, 10)}
    arrow.update((x, y) for x in range(8, 14) for y in range(x - 6, 22 - x))
    result = []
    for _ in range(4):
        result.append(arrow)
        arrow = {(15 - y, x) for x, y in arrow}
    rock = {(x, y) for x in range(3, 13) for y in range(4, 12)
            if abs(2*x - 15) + abs(2*y - 15) <= 12}
    return tuple(result + [rock])


SIGNS = glyphs()


def offsets(radius):
    return [(x, y) for x in range(-radius, radius + 1)
            for y in range(-radius, radius + 1) if max(abs(x), abs(y)) == radius]


def photo(label, dx, dy, group, rng):
    _, _, light, jitter, flips = group
    low = rng.randint(12, 45)
    high = low + rng.randint(*light)
    data = bytearray(PIXELS)
    for i in range(PIXELS):
        lit = (i % SIDE - dx, i // SIDE - dy) in SIGNS[label]
        value = high if lit != (rng.random() < flips) else low
        data[i] = value + rng.randint(-jitter, jitter)
    return bytes(data)


def mask(image):
    threshold = sum(image) // PIXELS
    return bytes(pixel > threshold for pixel in image)


def training():
    rng = Random(SEED)
    shifts = offsets(0) + offsets(1)
    for label in range(len(LABELS)):
        for i in range(N_TRAIN):
            dx, dy = shifts[i % len(shifts)]
            yield label, i % len(shifts), photo(label, dx, dy, TRAIN, rng)


def fit(samples):
    # 权重等于训练集中该位置亮起的次数。不做浮点除法。
    counts = [0] * (len(LABELS) * POSES)
    models = [bytearray(PIXELS) for _ in counts]
    for label, pose, image in samples:
        slot = label * POSES + pose
        counts[slot] += 1
        for i, lit in enumerate(mask(image)):
            models[slot][i] += lit
    if counts != [EXPOSURES] * len(models):
        raise ValueError("unbalanced training set")
    return tuple(tuple(map(bytes, models[i:i + POSES]))
                 for i in range(0, len(models), POSES))


def evaluation(seed=TEST_SEED):
    for k, group in enumerate(GROUPS, 1):
        rng = Random(seed + k)
        shifts = offsets(group[1])
        # 每个方向和每个平移位置都有同样多的样本，顺序随机。
        plan = [(label, *shifts[i % len(shifts)]) for label in range(len(LABELS))
                for i in range(N_TEST)]
        rng.shuffle(plan)
        for label, dx, dy in plan:
            yield group[0], label, dx, dy, photo(label, dx, dy, group, rng)


def classifier(models, scale):
    # CPU 用 ||x-w||² = ||x||² + ||w||² - 2 x·w，仅对亮点求内积。
    # 每类得分是所有位置中最小的平方距离，分数相同时取序号较小的类。
    bank = [[(sum(v*v for v in w), w) for w in group] for group in models]

    def predict(lit):
        base = len(lit) * scale * scale
        scores = [min(base + norm - 2*scale*sum(map(w.__getitem__, lit))
                      for norm, w in group) for group in bank]
        return (*scores, scores.index(min(scores)))
    return predict


def baseline():
    models = fit(training())
    predict = classifier(models, EXPOSURES)
    # 比较相同的图片、阈值和距离。plain 直接使用原画，pooled 合并所有位置。
    plain = classifier([(bytes((i % SIDE, i // SIDE) in shape for i in range(PIXELS)),)
                        for shape in SIGNS], 1)
    pooled = classifier([(bytes(map(sum, zip(*group))),) for group in models], N_TRAIN)
    groups = {g[0]: dict(correct=0, plain_correct=0, pooled_correct=0, total=0,
                        confusion=[[0] * len(LABELS) for _ in LABELS]) for g in GROUPS}
    inputs, targets, records = bytearray(), bytearray(), bytearray()
    for index, (group, truth, dx, dy, image) in enumerate(evaluation()):
        lit = [i for i, on in enumerate(mask(image)) if on]
        row = predict(lit)
        pred = row[-1]
        stat = groups[group]
        stat["total"] += 1
        stat["correct"] += pred == truth
        stat["plain_correct"] += plain(lit)[-1] == truth
        stat["pooled_correct"] += pooled(lit)[-1] == truth
        stat["confusion"][truth][pred] += 1  # 行为真值，列为预测
        if pred != truth and "first_miss" not in stat:
            stat["first_miss"] = dict(index=index, truth=LABELS[truth],
                                      prediction=LABELS[pred], dx=dx, dy=dy)
        inputs.extend(image)
        targets.append(truth)
        records.extend(ROW.pack(*row))
    for stat in groups.values():
        stat["accuracy"] = stat["correct"] / stat["total"]
    model = b"".join(w for group in models for w in group)
    report = dict(experiment="chuya-look-1", labels=LABELS, seed=SEED, test_seed=TEST_SEED,
                  train_per_class=N_TRAIN, test_per_class_per_group=N_TEST,
                  samples=len(targets), groups=groups, inputs_sha256=digest(inputs),
                  targets_sha256=digest(targets), model_sha256=digest(model),
                  cpu_sha256=digest(records))
    return report, bytes(inputs), model, bytes(records)


def digest(data):
    return hashlib.sha256(data).hexdigest()


# 手写 PTX，由 NVIDIA 驱动在本进程中即时加载。无需 nvcc 或第三方 Python 包。
# 每线程只处理一张原始灰度图，求平均亮度后直接累加 (10*亮点 - 模板权重)^2。
# 所有中间结果均为整数。最大距离 256*10*10=25600，最大像素和为 65280。
PTX = b""".version 7.0
.target sm_75
.address_size 64
.visible .entry classify(
    .param .u64 images,
    .param .u64 models,
    .param .u64 results,
    .param .u32 count
)
{
    .reg .pred %p;
    .reg .b32 %r<16>;
    .reg .b64 %rd<6>;
    ld.param.u32 %r3, [count];
    mov.u32 %r0, %ctaid.x;
    mov.u32 %r1, %ntid.x;
    mov.u32 %r2, %tid.x;
    mad.lo.u32 %r0, %r0, %r1, %r2;
    setp.ge.u32 %p, %r0, %r3;
    @%p ret;

    ld.param.u64 %rd1, [images];
    ld.param.u64 %rd2, [models];
    ld.param.u64 %rd3, [results];
    mul.wide.u32 %rd4, %r0, 256;
    add.u64 %rd1, %rd1, %rd4;
    mul.wide.u32 %rd4, %r0, 24;
    add.u64 %rd3, %rd3, %rd4;

    mov.u64 %rd5, %rd1;
    mov.u32 %r4, 0;
    mov.u32 %r5, 0;
MEAN:
    ld.global.u8 %r6, [%rd5];
    add.u32 %r5, %r5, %r6;
    add.u64 %rd5, %rd5, 1;
    add.u32 %r4, %r4, 1;
    setp.lt.u32 %p, %r4, 256;
    @%p bra MEAN;
    shr.u32 %r5, %r5, 8;

    mov.u32 %r11, 0;
    mov.u32 %r12, 25601;
    mov.u32 %r13, 0;
CLASS_LOOP:
    mov.u32 %r14, 25601;
    mov.u32 %r15, 0;
POSE_LOOP:
    mov.u64 %rd5, %rd1;
    mov.u32 %r4, 0;
    mov.u32 %r10, 0;
PIXEL_LOOP:
    ld.global.u8 %r6, [%rd5];
    ld.global.u8 %r7, [%rd2];
    setp.gt.u32 %p, %r6, %r5;
    selp.u32 %r8, 10, 0, %p;
    sub.s32 %r9, %r8, %r7;
    mad.lo.s32 %r10, %r9, %r9, %r10;
    add.u64 %rd5, %rd5, 1;
    add.u64 %rd2, %rd2, 1;
    add.u32 %r4, %r4, 1;
    setp.lt.u32 %p, %r4, 256;
    @%p bra PIXEL_LOOP;
    min.u32 %r14, %r14, %r10;
    add.u32 %r15, %r15, 1;
    setp.lt.u32 %p, %r15, 9;
    @%p bra POSE_LOOP;
    st.global.u32 [%rd3], %r14;
    add.u64 %rd3, %rd3, 4;
    setp.lt.u32 %p, %r14, %r12;
    @%p mov.u32 %r12, %r14;
    @%p mov.u32 %r13, %r11;
    add.u32 %r11, %r11, 1;
    setp.lt.u32 %p, %r11, 5;
    @%p bra CLASS_LOOP;
    st.global.u32 [%rd3], %r13;
    ret;
}
"""


def cuda_api():
    if sys.platform != "win32" or C.sizeof(C.c_void_p) != 8:
        raise RuntimeError("GPU mode requires 64-bit Python on Windows")
    # 只允许系统目录中的 Windows NVIDIA 驱动，不从当前目录或 PATH 搜 DLL。
    system32 = 0x800  # LOAD_LIBRARY_SEARCH_SYSTEM32
    driver = C.WinDLL("nvcuda.dll", winmode=system32)
    ptr, uint, sint = C.c_void_p, C.c_uint, C.c_int
    device_ptr = C.c_uint64
    signatures = {
        "cuInit": (uint,),
        "cuDriverGetVersion": (C.POINTER(sint),),
        "cuDeviceGet": (C.POINTER(sint), sint),
        "cuDeviceGetName": (ptr, sint, sint),
        "cuCtxCreate_v2": (C.POINTER(ptr), uint, sint),
        "cuCtxDestroy_v2": (ptr,),
        "cuModuleLoadData": (C.POINTER(ptr), C.c_char_p),
        "cuModuleGetFunction": (C.POINTER(ptr), ptr, C.c_char_p),
        "cuModuleUnload": (ptr,),
        "cuMemAlloc_v2": (C.POINTER(device_ptr), C.c_size_t),
        "cuMemFree_v2": (device_ptr,),
        "cuMemcpyHtoD_v2": (device_ptr, C.c_char_p, C.c_size_t),
        "cuMemcpyDtoH_v2": (ptr, device_ptr, C.c_size_t),
        "cuLaunchKernel": (ptr, uint, uint, uint, uint, uint, uint, uint,
                           ptr, C.POINTER(ptr), C.POINTER(ptr)),
        "cuCtxSynchronize": (),
        "cuGetErrorName": (sint, C.POINTER(C.c_char_p)),
        "cuGetErrorString": (sint, C.POINTER(C.c_char_p)),
    }
    for name, types in signatures.items():
        func = getattr(driver, name)
        func.argtypes, func.restype = types, sint

    def call(name, *args):
        code = getattr(driver, name)(*args)
        if code:
            details = []
            for getter in (driver.cuGetErrorName, driver.cuGetErrorString):
                value = C.c_char_p()
                if getter(code, C.byref(value)) == 0 and value.value:
                    details.append(value.value.decode("ascii", "replace"))
            raise RuntimeError(f"{name} returned {code} {' '.join(details)}")
    return call


def layout(inputs, model):
    # 核对手写内核的尺寸，避免有一端单独改变导致读写越界。
    if (PIXELS, POSES, EXPOSURES, len(LABELS), ROW.size) != (256, 9, 10, 5, 24):
        raise ValueError("unexpected PTX layout")
    if len(model) != 5 * 9 * 256 or max(model) > EXPOSURES:
        raise ValueError("invalid model")
    count, remainder = divmod(len(inputs), PIXELS)
    if remainder or not 0 < count <= MAX_BATCH:
        raise ValueError("invalid or oversized image batch")
    size = len(inputs) + len(model) + ROW.size * count
    if size >= 1024**2:
        raise ValueError("device buffers exceed budget")
    return count, size


def on_gpu(inputs, model):
    count, size = layout(inputs, model)
    # 仅在本进程内禁用 PTX 缓存，不修改 Windows 系统设置。
    with ExitStack() as cleanup:
        if "CUDA_CACHE_DISABLE" in os.environ:
            cleanup.callback(os.environ.__setitem__, "CUDA_CACHE_DISABLE", os.environ["CUDA_CACHE_DISABLE"])
        else:
            cleanup.callback(os.environ.pop, "CUDA_CACHE_DISABLE", None)
        os.environ["CUDA_CACHE_DISABLE"] = "1"
        call = cuda_api()
        device, version = C.c_int(), C.c_int()
        name = C.create_string_buffer(256)
        ctx, module, kernel = C.c_void_p(), C.c_void_p(), C.c_void_p()
        call("cuInit", 0)
        call("cuDriverGetVersion", C.byref(version))
        call("cuDeviceGet", C.byref(device), 0)
        call("cuDeviceGetName", name, len(name), device)
        call("cuCtxCreate_v2", C.byref(ctx), 0, device)
        cleanup.callback(call, "cuCtxDestroy_v2", ctx)
        call("cuModuleLoadData", C.byref(module), PTX)
        cleanup.callback(call, "cuModuleUnload", module)
        call("cuModuleGetFunction", C.byref(kernel), module, b"classify")

        def upload(data):
            addr = C.c_uint64()
            call("cuMemAlloc_v2", C.byref(addr), len(data))
            cleanup.callback(call, "cuMemFree_v2", addr)
            call("cuMemcpyHtoD_v2", addr, data, len(data))
            return addr

        # 预填无效值，漏写任何一项都会在逐项核对时暴露。
        output = C.create_string_buffer(count * ROW.size)
        args = [upload(inputs), upload(model), upload(b"\xff" * len(output)), C.c_uint(count)]
        params = (C.c_void_p * len(args))(*(C.addressof(arg) for arg in args))
        blocks = (count + BLOCK - 1) // BLOCK
        call("cuLaunchKernel", kernel, blocks, 1, 1, BLOCK, 1, 1, 0, None, params, None)
        call("cuCtxSynchronize")
        call("cuMemcpyDtoH_v2", output, args[2], len(output))
        info = dict(device=name.value.decode("ascii", "replace"), driver_api=version.value,
                    buffer_bytes=size, blocks=blocks, threads_per_block=BLOCK)
        return output.raw, info


def compare(cpu, gpu):
    if len(cpu) != len(gpu) or not cpu or len(cpu) % ROW.size:
        raise ValueError("invalid output size")
    check = dict(compared=0, different_rows=0, different_scores=0,
                 different_labels=0, gpu_sha256=digest(gpu))
    for index, (a, b) in enumerate(zip(ROW.iter_unpack(cpu), ROW.iter_unpack(gpu))):
        check["compared"] += 1
        if a != b:
            check["different_rows"] += 1
            check["different_scores"] += sum(x != y for x, y in zip(a[:-1], b[:-1]))
            check["different_labels"] += a[-1] != b[-1]
            check.setdefault("first_difference", dict(index=index, cpu=a, gpu=b))
    check["status"] = "match" if not check["different_rows"] else "mismatch"
    return check


def summary(report):
    print("CPU   plain  pooled  9 poses   accuracy   confusion (truth rows, predicted columns)")
    print("labels", *report["labels"])
    for key, group in report["groups"].items():
        print(f"{key:6} {group['plain_correct']:4d} {group['pooled_correct']:6d} "
              f"{group['correct']:4d}/{group['total']}   {group['accuracy']:7.2%}")
        for row in group["confusion"]:
            print("   ", *row)
    for key in ("inputs_sha256", "targets_sha256", "model_sha256", "cpu_sha256"):
        print(key, report[key])
    print("GPU", json.dumps(report["gpu"], ensure_ascii=True))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Classify synthetic signs. CPU by default.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--cpu", action="store_true", help="CPU reference only")
    mode.add_argument("--gpu", action="store_true", help="also verify on the Windows NVIDIA driver")
    parser.add_argument("--json", action="store_true", help="emit one JSON object")
    args = parser.parse_args(argv)
    report, inputs, model, cpu = baseline()
    report["gpu"] = dict(status="not_requested")
    code = 0
    if args.gpu:
        try:
            output, info = on_gpu(inputs, model)
            report["gpu"] = {**info, **compare(cpu, output)}
            if report["gpu"]["status"] != "match":
                code = 3
        except (OSError, RuntimeError, ValueError, AttributeError, C.ArgumentError) as err:
            report["gpu"] = dict(status="failed", error=str(err))
            code = 2
    if args.json:
        print(json.dumps(report, ensure_ascii=True, separators=(",", ":")))
    else:
        summary(report)
    return code


if __name__ == "__main__":
    sys.exit(main())
