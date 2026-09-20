# -*- coding: utf-8 -*-
"""生成一张带完整 NAI 元数据的测试 PNG，供无头浏览器自测使用。"""
import json
import os

from PIL import Image
from PIL.PngImagePlugin import PngInfo

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_test_nai_sample.png")

COMMENT = {
    "prompt": "1girl, silver hair, blue eyes, {best quality}, masterpiece, very aesthetic, outdoor, night, city lights",
    "uc": "lowres, bad anatomy, worst quality, watermark",
    "steps": 28,
    "scale": 5.5,
    "cfg_rescale": 0.3,
    "seed": 1234567890,
    "sampler": "k_euler_ancestral",
    "noise_schedule": "karras",
    "sm": True,
    "sm_dyn": False,
    "skip_cfg_above_sigma": 19,
    "model": "nai-diffusion-4-5-full",
    "width": 832,
    "height": 1216,
    "v4_prompt": {
        "caption": {
            "base_caption": "1girl, silver hair, blue eyes, outdoor, night, city lights",
            "char_captions": [
                {"char_caption": "girl, silver hair, blue eyes, white dress",
                 "centers": [{"x": 0.35, "y": 0.45}]},
                {"char_caption": "boy, black hair, school uniform",
                 "centers": [{"x": 0.68, "y": 0.52}]},
            ],
        },
        "use_coords": False,
        "use_order": True,
    },
    "v4_negative_prompt": {
        "caption": {"base_caption": "lowres, bad anatomy",
                    "char_captions": [{"char_caption": "bad hands"},
                                      {"char_caption": "extra limbs"}]},
        "legacy_uc": False,
    },
    "legacy_uc": False,
}

img = Image.new("RGBA", (832, 1216), (18, 24, 40, 255))
meta = PngInfo()
meta.add_text("Description", COMMENT["prompt"])
meta.add_text("Software", "NovelAI")
meta.add_text("Source", "Stable Diffusion XL C47E6EB0")
meta.add_text("Comment", json.dumps(COMMENT, ensure_ascii=False))
img.save(OUT, "PNG", pnginfo=meta)
img.close()
print("wrote", OUT, os.path.getsize(OUT), "bytes")
