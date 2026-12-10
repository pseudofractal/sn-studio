"""Dump the reference Python decoder's per-object outlines as JSON for the TypeScript parity test.

Usage:
    python dump_reference.py PYTHON_DECODER_DIR NOTE.note OUT.json

PYTHON_DECODER_DIR holds the reference modules (onyx_note.py, render_note.py, neopen.py, ...).
The output lists, per page and object in paint order (deleted objects included), the outline
pieces `render_note` would rasterise: chains (points + radii), polygons and hulls, in page units.
Shapes give their fills and their stroke outline separately.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def outline_json(outline) -> dict:
    return {
        "chains": [{"points": [list(p) for p in points], "radii": list(radii)} for points, radii in outline.chains],
        "polygons": [[list(p) for p in polygon] for polygon in outline.polygons],
        "hulls": [[list(p) for p in hull] for hull in outline.hulls],
    }


def main() -> None:
    decoder_dir, note_path, out_path = (Path(arg) for arg in sys.argv[1:4])
    sys.path.insert(0, str(decoder_dir))
    import render_note  # noqa: PLC0415 - the reference modules are found at run time
    from onyx_note import PEN_KINDS, ObjectKind, read_note  # noqa: PLC0415
    from shapes import shape_page_outline  # noqa: PLC0415
    from strokes import Outline, round_stroke  # noqa: PLC0415

    note = read_note(note_path)
    pages = []
    for page in note.pages:
        objects = []
        for obj in page.visible_objects(include_deleted=True):
            record = {"uuid": obj.uuid, "kind": obj.kind, "deleted": obj.deleted}
            if obj.kind in PEN_KINDS and obj.points:
                record["outline"] = outline_json(render_note.pen_outline(obj))
            elif obj.kind == ObjectKind.SHAPE:
                outline = shape_page_outline(obj)
                width = max(obj.page_width, render_note.MIN_STROKE_WIDTH)
                stroke = Outline(polygons=list(outline["arrowheads"]))
                fills = []
                for path in outline["paths"]:
                    points = path["points"]
                    if path["fill_argb"] is not None:
                        fills.append({"argb": path["fill_argb"], "outline": outline_json(Outline(polygons=[points]))})
                    ring = points + points[:1] if path["closed"] else points
                    stroke.extend(round_stroke(ring, [width] * len(ring)))
                record["fills"] = fills
                record["stroke"] = outline_json(stroke)
            objects.append(record)
        pages.append({"uuid": page.uuid, "width": page.width, "height": page.height, "objects": objects})
    Path(out_path).write_text(json.dumps({"title": note.title, "pages": pages}))


if __name__ == "__main__":
    main()
