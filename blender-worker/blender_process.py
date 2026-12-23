"""Repository-owned Blender script. Only this fixed script is executed by the worker."""
from __future__ import annotations
import argparse, sys
from pathlib import Path
import bpy

def arguments():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args(argv)

def main():
    args = arguments()
    source = Path(args.input).resolve(strict=True)
    destination = Path(args.output).resolve()
    if source == destination:
        raise RuntimeError("Input and output must be different.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    # Preserve source geometry, hierarchy, transforms, materials and animation.
    for image in bpy.data.images:
        if image.source == "FILE" and image.packed_file is None:
            try:
                image.pack()
            except RuntimeError:
                pass
    # Remove only unused datablocks; never execute asset-supplied scripts.
    for datablocks in (bpy.data.meshes, bpy.data.materials, bpy.data.images,
                       bpy.data.cameras, bpy.data.lights, bpy.data.curves):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB",
        export_image_format="AUTO", export_materials="EXPORT",
        export_animations=True, export_skins=True, export_yup=True)
    print(f"Omini Blender worker: {bpy.app.version_string}")

if __name__ == "__main__":
    main()
