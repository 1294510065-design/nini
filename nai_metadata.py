#!/usr/bin/env python3
"""
NovelAI 图片元数据提取工具
提取 NovelAI 生成 PNG 中的隐藏 JSON 元数据（正负提示词、Seed、Steps、Scale、Sampler 等）
"""

import gzip
import json
import os
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Optional
from PIL import Image


@dataclass
class NaiMetadata:
    """NovelAI 图片元数据结构"""
    file_path: str = ""
    file_format: str = ""
    file_size: tuple = (0, 0)
    success: bool = False
    error: str = ""

    # 基础信息
    software: str = ""
    source: str = ""
    description: str = ""

    # Comment 中解析出的详细参数
    prompt: str = ""
    negative_prompt: str = ""
    seed: Any = None
    steps: int = 0
    scale: float = 0.0
    sampler: str = ""
    noise_schedule: str = ""
    strength: float = 0.0
    width: int = 0
    height: int = 0
    clip_skip: int = 0
    model: str = ""

    # 多角色参考（v4_prompt / v4_negative_prompt 的 char_captions）
    # [{ "prompt": str, "negative_prompt": str, "x": float, "y": float }, ...]
    characters: list = field(default_factory=list)
    # 生成设置分组（供前端「Settings」勾选项一次性套用）
    settings: dict = field(default_factory=dict)
    # 是否真的检出了可用的 NovelAI 元数据（供前端决定要不要弹「导入元数据」区）
    has_metadata: bool = False

    # 其他未知字段
    extra: dict = field(default_factory=dict)
    # 原始 Comment JSON 全部数据
    comment_raw: dict = field(default_factory=dict)
    # 提取方式：png_metadata / stealth_pngcomp
    extraction_method: str = ""
    caution: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


class NaiMetadataExtractor:
    """NovelAI PNG 元数据提取器"""

    @staticmethod
    def extract(image_path: str) -> NaiMetadata:
        """
        从 NovelAI 生成的 PNG 中提取元数据，返回 NaiMetadata 对象。
        兼容 JPG / 非 NAI 图片 / 元数据缺失等边界情况。
        """
        result = NaiMetadata(file_path=str(image_path))

        try:
            path = Path(image_path)
            if not path.exists():
                result.error = f"文件不存在: {image_path}"
                return result
        except OSError as e:
            result.error = f"文件路径无效: {e}"
            return result

        try:
            img = Image.open(image_path)
            result.file_format = img.format or "UNKNOWN"
            result.file_size = img.size
            info = img.info
            img_width, img_height = img.size
            img.close()
        except Exception as e:
            result.error = f"无法打开图片: {e}"
            return result

        # 读取基础字段
        result.software = info.get("Software", "")
        result.source = info.get("Source", "")
        result.description = info.get("Description", "")

        # 解析 Comment 字段
        comment_raw = info.get("Comment", None)
        if comment_raw:
            try:
                comment_data = json.loads(comment_raw)
                NaiMetadataExtractor._fill_from_comment(
                    result, comment_data, img_width, img_height
                )
                result.extraction_method = "png_metadata"
                result.success = True

            except (json.JSONDecodeError, UnicodeDecodeError) as e:
                result.error = f"Comment 字段 JSON 解析失败: {e}"
                result.caution = f"原始内容(截断): {str(comment_raw)[:200]}"
                return result

        # 降级：没有 Comment 但有 Description
        if not result.success and result.description:
            result.prompt = result.description
            result.extraction_method = "png_metadata"
            result.success = True
            result.caution = "仅有 Description 字段，缺少详细生成参数（图片可能经过处理）"

        # 如果仍无任何有效数据，尝试隐写术提取
        if not result.success:
            stealth_data = NaiMetadataExtractor._extract_stealth(image_path)
            if stealth_data:
                NaiMetadataExtractor._apply_stealth_data(
                    result, stealth_data, img_width, img_height
                )
                result.success = True
                result.extraction_method = "stealth_pngcomp"

        # 仍然无数据，生成错误提示
        if not result.success:
            if result.file_format == "JPEG":
                result.error = (
                    "图片为 JPEG 格式，NovelAI 元数据已被压缩抹除。"
                    "JPEG 通常由微信/QQ/截图等工具转换生成，"
                    "请使用 NovelAI 官网直接下载的原始 PNG 文件。"
                )
            elif "NovelAI" not in result.software and "nai" not in result.software.lower():
                result.error = "非 NovelAI 生成图片，或元数据已被清除（Description/Comment 字段均不存在）"
            else:
                result.error = "元数据不完整，无法提取有效信息"

        # 收集所有未知字段到 extra
        known_keys = {"Software", "Source", "Description", "Comment",
                       "jfif", "jfif_version", "jfif_unit", "jfif_density",
                       "icc_profile", "exif", "dpi"}
        for key, value in info.items():
            if key not in known_keys:
                try:
                    result.extra[key] = str(value)[:500]
                except Exception:
                    result.extra[key] = "[binary data]"

        return result

    @staticmethod
    def extract_json(image_path: str) -> dict:
        """提取元数据并返回 dict（核心方法）"""
        return NaiMetadataExtractor.extract(image_path).to_dict()

    # ── 共用解析：把 NovelAI Comment JSON 填进 NaiMetadata ─────
    #  （tEXt/iTXt 块 与 LSB 隐写两条路径都走这里，避免逻辑分叉）

    @staticmethod
    def _fill_from_comment(result: 'NaiMetadata', comment_data: dict,
                           img_width: int, img_height: int) -> None:
        """把 Comment JSON 的字段（含多角色 / 设置分组）填进 NaiMetadata。"""
        if not isinstance(comment_data, dict):
            return

        result.comment_raw = comment_data

        # 正向提示词：优先顶层 prompt，回退 v4_prompt.caption.base_caption
        v4p = comment_data.get("v4_prompt")
        base_caption = ""
        if isinstance(v4p, dict):
            caption = v4p.get("caption")
            if isinstance(caption, dict):
                base_caption = caption.get("base_caption") or ""

        result.prompt = comment_data.get("prompt") or base_caption or result.description
        result.negative_prompt = comment_data.get("uc", "")
        result.seed = comment_data.get("seed")
        result.steps = comment_data.get("steps", 0)
        result.scale = comment_data.get("scale", 0.0)

        sampler_val = comment_data.get("sampler") or comment_data.get("sampler_name") or ""
        if not sampler_val:
            # 兼容极少数把 sm 写成采样器字符串的旧格式（正常 sm 是布尔）
            sm_val = comment_data.get("sm")
            if isinstance(sm_val, str):
                sampler_val = sm_val
        result.sampler = sampler_val

        result.noise_schedule = comment_data.get("noise_schedule", comment_data.get("noise", ""))
        result.strength = comment_data.get("strength", 0.0)
        result.width = comment_data.get("width", img_width)
        result.height = comment_data.get("height", img_height)
        result.clip_skip = comment_data.get("clip_skip", 0)
        result.model = comment_data.get("model", "")

        # 多角色参考
        result.characters = NaiMetadataExtractor._parse_characters(comment_data)

        # 生成设置分组（前端「Settings」勾选项一次性套用）
        result.settings = {
            "model": result.model,
            "width": result.width,
            "height": result.height,
            "steps": result.steps,
            "scale": result.scale,
            "cfg_rescale": comment_data.get("cfg_rescale", 0.0),
            "sampler": result.sampler,
            "noise_schedule": result.noise_schedule,
            "sm": bool(comment_data.get("sm", False)),
            "sm_dyn": bool(comment_data.get("sm_dyn", False)),
            # Variety+ 在 NAI 元数据里表现为 skip_cfg_above_sigma = 19
            "variety_plus": comment_data.get("skip_cfg_above_sigma") == 19,
        }
        result.has_metadata = True

    @staticmethod
    def _parse_characters(comment_data: dict) -> list:
        """从 v4_prompt / v4_negative_prompt 的 char_captions 还原多角色参考。

        NAI 元数据里角色信息长这样：
            v4_prompt.caption.char_captions = [
                {"char_caption": "...", "centers": [{"x": 0.5, "y": 0.5}]}, ...
            ]
            v4_negative_prompt.caption.char_captions = [{"char_caption": "..."}, ...]
        按索引一一对应（负向可能为空/缺失）。
        """
        chars = []
        try:
            if not isinstance(comment_data, dict):
                return chars

            caps = None
            v4p = comment_data.get("v4_prompt")
            if isinstance(v4p, dict) and isinstance(v4p.get("caption"), dict):
                caps = v4p["caption"].get("char_captions")
            if not isinstance(caps, list):
                return chars

            ncaps = []
            v4np = comment_data.get("v4_negative_prompt")
            if isinstance(v4np, dict) and isinstance(v4np.get("caption"), dict):
                _nc = v4np["caption"].get("char_captions")
                if isinstance(_nc, list):
                    ncaps = _nc

            for i, item in enumerate(caps):
                if not isinstance(item, dict):
                    continue
                cx, cy = 0.5, 0.5
                centers = item.get("centers")
                if isinstance(centers, list) and centers and isinstance(centers[0], dict):
                    try:
                        cx = float(centers[0].get("x", 0.5))
                        cy = float(centers[0].get("y", 0.5))
                    except (TypeError, ValueError):
                        cx, cy = 0.5, 0.5
                neg = ""
                if i < len(ncaps) and isinstance(ncaps[i], dict):
                    neg = ncaps[i].get("char_caption", "") or ""
                chars.append({
                    "prompt": item.get("char_caption", "") or "",
                    "negative_prompt": neg,
                    "x": cx,
                    "y": cy,
                })
        except Exception:
            return chars
        return chars

    # ── 隐写术提取（stealth_pngcomp） ─────────────────

    STEALTH_MARKER = b"stealth_pngcomp"

    @staticmethod
    def _extract_lsb_from_alpha(pixels: bytes, width: int, height: int) -> bytearray:
        """
        从像素数据的 Alpha 通道最低位提取隐藏字节。
        """
        total_pixels = width * height
        total_bytes = (total_pixels // 8)
        result = bytearray(total_bytes)
        byte_idx = 0
        bit_buffer = 0
        bit_count = 0

        # RGBA: 每像素 4 字节 (R, G, B, A)，Alpha 在偏移 +3
        for px in range(total_pixels):
            alpha = pixels[px * 4 + 3]
            bit_buffer = (bit_buffer << 1) | (alpha & 1)
            bit_count += 1
            if bit_count == 8:
                result[byte_idx] = bit_buffer
                byte_idx += 1
                bit_buffer = 0
                bit_count = 0
                if byte_idx >= total_bytes:
                    break

        return result

    @staticmethod
    def _extract_stealth(image_path: str) -> Optional[dict]:
        """
        从像素 Alpha 通道隐写术中提取 NovelAI 元数据。
        """
        try:
            img = Image.open(image_path)
            if img.mode not in ("RGBA", "RGB", "P"):
                img.close()
                return None

            if img.mode != "RGBA":
                img = img.convert("RGBA")

            pixels = img.tobytes()
            w, h = img.size
            img.close()

            # 提取 LSB 字节
            data = NaiMetadataExtractor._extract_lsb_from_alpha(pixels, w, h)
            marker = NaiMetadataExtractor.STEALTH_MARKER

            # 检查标记
            if len(data) < len(marker) + 4:
                return None
            if data[:len(marker)] != marker:
                return None

            # 读取压缩数据大小（大端 32 位，单位：bits）
            offset = len(marker)
            compressed_size_bits = (data[offset] << 24 | data[offset+1] << 16 |
                                    data[offset+2] << 8 | data[offset+3])
            compressed_size_bytes = compressed_size_bits // 8
            offset += 4

            if offset + compressed_size_bytes > len(data):
                return None

            compressed = bytes(data[offset:offset + compressed_size_bytes])

            # gzip 解压
            decompressed = gzip.decompress(compressed)
            meta_dict = json.loads(decompressed)

            if isinstance(meta_dict.get("Comment"), str):
                try:
                    meta_dict["Comment"] = json.loads(meta_dict["Comment"])
                except (json.JSONDecodeError, TypeError):
                    pass

            return meta_dict

        except Exception:
            return None

    @staticmethod
    def _apply_stealth_data(result: 'NaiMetadata', stealth_data: dict, img_width: int, img_height: int):
        """将隐写术提取的数据填充到 NaiMetadata 结构"""
        result.description = stealth_data.get("Description", "")
        result.software = stealth_data.get("Software", "")
        result.source = stealth_data.get("Source", "")

        comment = stealth_data.get("Comment", {})
        if isinstance(comment, dict):
            NaiMetadataExtractor._fill_from_comment(result, comment, img_width, img_height)
        elif isinstance(comment, str) and comment.strip():
            try:
                NaiMetadataExtractor._fill_from_comment(
                    result, json.loads(comment), img_width, img_height
                )
            except (json.JSONDecodeError, TypeError):
                pass

        if not result.prompt:
            result.prompt = stealth_data.get("prompt", result.description)


def create_api_handler(image_path: str) -> dict:
    """供 server.py 调用的 API 处理函数"""
    meta = NaiMetadataExtractor.extract(image_path)
    result = meta.to_dict()

    return {
        "code": 0 if meta.success else -1,
        "message": "提取成功" if meta.success else meta.error,
        "data": result if meta.success else None,
    }
