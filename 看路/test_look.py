"""纯 CPU 自测。python -I -B -S test_look.py，不加载显卡驱动。"""
import ctypes
import hashlib
import importlib.util
import io
import json
import os
from collections import Counter
from contextlib import redirect_stdout
from pathlib import Path
import struct
import unittest
from unittest.mock import patch

# -I 不把脚本所在目录加入搜索路径，只按绝对路径加载同目录中的实验入口。
spec = importlib.util.spec_from_file_location("chuya_look", Path(__file__).resolve().with_name("look.py"))
look = importlib.util.module_from_spec(spec)
spec.loader.exec_module(look)


def threshold(image):
    total = sum(image)
    return [p * len(image) > total for p in image]


def direct(image, templates):
    # 独立参考：逐像素直接求平方差，不复用入口的点积、二值化或分类函数。
    seen = [10 * on for on in threshold(image)]
    scores = []
    for banks in templates:
        scores.append(min(sum((x-y)*(x-y) for x, y in zip(seen, w)) for w in banks))
    return (*scores, min(range(5), key=scores.__getitem__))


class LookTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.train = list(look.training())
        cls.test = list(look.evaluation())
        cls.report, cls.images, cls.model, cls.reference = look.baseline()

    def test_original_signs_and_pose_coverage(self):
        self.assertEqual(look.LABELS, ("right", "down", "left", "up", "stone"))
        for index, tip in enumerate(((13, 7), (8, 13), (2, 8), (7, 2))):
            self.assertIn(tip, look.SIGNS[index])
            self.assertNotIn(tip, look.SIGNS[4])
            self.assertEqual({(15-y, x) for x, y in look.SIGNS[index]},
                             look.SIGNS[(index + 1) % 4])
        expected = {(label, p): 10 for label in range(5) for p in range(9)}
        self.assertEqual(Counter((label, p) for label, p, _ in self.train), expected)
        for group, radius, *_ in look.GROUPS:
            cases = [(label, dx, dy) for g, label, dx, dy, _ in self.test if g == group]
            self.assertEqual(len(cases), 400)
            self.assertTrue(all(max(abs(x), abs(y)) == radius for _, x, y in cases))
            n = {0: 1, 1: 8, 2: 16}[radius]
            self.assertEqual(len(set(cases)), n * 5)
            self.assertEqual(set(Counter(cases).values()), {80 // n})

    def test_splits(self):
        train = {r[-1] for r in self.train}
        dev = {r[-1] for r in look.evaluation(look.SEED)}
        test = {r[-1] for r in self.test}
        self.assertEqual((len(train), len(dev), len(test)), (450, 2000, 2000))
        self.assertFalse((train | dev) & test)
        self.assertEqual(self.images, b"".join(r[-1] for r in self.test))
        self.assertTrue(all(len(im) == 256 for im in train | test))
        with self.assertRaises(ValueError):
            look.fit(self.train[1:])

    def test_all_scores_and_confusion(self):
        # 重新按 (动作, 位置) 汇集训练曝光，按独立算法复算 10000 个分数、2000 个类别。
        frames = [[[] for _ in range(9)] for _ in range(5)]
        for label, pose, image in self.train:
            frames[label][pose].append(threshold(image))
        templates = [[bytes(sum(values) for values in zip(*pose)) for pose in group]
                     for group in frames]
        self.assertEqual(b"".join(w for group in templates for w in group), self.model)
        counts = {g[0]: [[0]*5 for _ in range(5)] for g in look.GROUPS}
        for i, (group, truth, _, _, image) in enumerate(self.test):
            row = direct(image, templates)
            self.assertEqual(row, struct.unpack_from("<6I", self.reference, 24*i), i)
            counts[group][truth][row[-1]] += 1
        for key, matrix in counts.items():
            stat = self.report["groups"][key]
            self.assertEqual(stat["confusion"], matrix)
            correct = sum(matrix[k][k] for k in range(5))
            self.assertEqual(stat["correct"], correct)
            self.assertEqual(stat["accuracy"], correct / 400)

    def test_fixed_results(self):
        self.assertEqual(self.report["samples"], 2000)
        for name, expected in {"clean": (400, 400, 400), "dim": (400, 400, 400),
                               "noise": (400, 400, 400), "shift": (320, 320, 400),
                               "stress": (96, 122, 325)}.items():
            stat = self.report["groups"][name]
            self.assertEqual((stat["plain_correct"], stat["pooled_correct"], stat["correct"]), expected)
        for key, data, expected in (
            ("inputs", self.images, "ccf9a01b84b0400d3f76ecf723dee82a288809cd163aa1ded6037566b05013c0"),
            ("targets", bytes(r[1] for r in self.test), "7c0da9c96a50f1a155179e816c0b44108fb33a19a43edbc1d36b7e7a507ee716"),
            ("model", self.model, "7cf37a954553d7e2f0c530f6bedb1c5cabfd3a491ae88830c194799466cdbbc1"),
            ("cpu", self.reference, "be54240043f4be48f45726a3e740f740d817fde7968b94c1fe8210625a76951b"),
        ):
            self.assertEqual(hashlib.sha256(data).hexdigest(), expected)
            self.assertEqual(self.report[key + "_sha256"], expected)

    def test_threshold_and_tie(self):
        self.assertEqual(look.mask(bytes([90] * 256)), bytes(256))
        self.assertEqual(look.mask(bytes([90] * 255 + [91])), bytes(255) + b"\x01")
        equal = [(bytes(256),) for _ in range(5)]
        self.assertEqual(look.classifier(equal, 10)([5, 9]), (200, 200, 200, 200, 200, 0))

    def test_capacity_and_partial_final_block(self):
        self.assertEqual(look.layout(self.images, self.model), (2000, 571520))
        self.assertNotEqual(2000 % look.BLOCK, 0)
        self.assertLess(look.layout(bytes(look.MAX_BATCH*256), self.model)[1], 1024**2)
        for data in (b"", self.images[:-1], bytes((look.MAX_BATCH+1)*256)):
            with self.assertRaises(ValueError):
                look.layout(data, self.model)
        for model in (self.model[1:], b"\xff" + self.model[1:]):
            with self.assertRaises(ValueError):
                look.layout(self.images, model)

    def test_comparison_detects_both_failure_modes(self):
        result = look.compare(self.reference, self.reference)
        self.assertEqual((result["status"], result["compared"]), ("match", 2000))
        other = bytearray(self.reference)
        other[24*83 + 16] ^= 1   # 标签相同，但某个分数错误
        other[24*1999 + 20] ^= 1  # 最后一行的标签错误
        result = look.compare(self.reference, other)
        self.assertEqual(result["status"], "mismatch")
        self.assertEqual(result["first_difference"]["index"], 83)
        self.assertEqual((result["different_rows"], result["different_scores"],
                          result["different_labels"]), (2, 1, 1))
        with self.assertRaises(ValueError):
            look.compare(self.reference, self.reference[:-1])

    def test_injected_driver_failure_preserves_cpu_and_releases_resources(self):
        # 强制在提交之前失败，仅检查参数传递和清理，不将模拟调用计作 GPU 实测。
        events, sizes = [], []

        def failing_driver(name, *args):
            events.append(name)
            if name == "cuMemAlloc_v2":
                sizes.append(args[1])
                ctypes.cast(args[0], ctypes.POINTER(ctypes.c_uint64))[0] = len(sizes)
            if name == "cuLaunchKernel":
                self.assertEqual(args[1:8], (16, 1, 1, 128, 1, 1, 0))
                self.assertEqual([ctypes.c_uint64.from_address(args[9][i]).value
                                  for i in range(3)], [1, 2, 3])
                self.assertEqual(ctypes.c_uint.from_address(args[9][3]).value, 2000)
                raise RuntimeError("test failure before launch")

        env = os.environ.get("CUDA_CACHE_DISABLE")
        captured = io.StringIO()
        with patch.object(look, "cuda_api", return_value=failing_driver), redirect_stdout(captured):
            self.assertEqual(look.main(["--gpu", "--json"]), 2)
        report = json.loads(captured.getvalue())
        self.assertEqual(report["gpu"]["status"], "failed")
        self.assertEqual(report["cpu_sha256"], self.report["cpu_sha256"])
        self.assertEqual(sizes, [512000, 11520, 48000])
        self.assertEqual(events[-5:], ["cuMemFree_v2"]*3 + ["cuModuleUnload", "cuCtxDestroy_v2"])
        self.assertEqual(os.environ.get("CUDA_CACHE_DISABLE"), env)


if __name__ == "__main__":
    unittest.main(verbosity=2)
