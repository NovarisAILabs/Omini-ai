bl_info = {
    "name": "Omini Safe Studio Bridge",
    "author": "Novaris AI Labs",
    "version": (0, 1, 0),
    "blender": (3, 6, 0),
    "location": "Edit > Preferences > Add-ons",
    "description": "Loopback-only, allowlisted bridge for Omini Game Studio",
    "category": "System",
}

import bpy
import hmac
import json
import os
import queue
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from bpy.props import StringProperty

HOST = "127.0.0.1"
PORT = 43128
COMMANDS = queue.Queue()
SERVER = None
SERVER_THREAD = None
BRIDGE_TOKEN = ""
BLENDER_VERSION = "unknown"
SAFE_NAME = re.compile(r"^[A-Za-z0-9 _.-]{1,64}$")
SAFE_FILE = re.compile(r"^[A-Za-z0-9_-]{1,64}\.glb$", re.IGNORECASE)


def _prefs():
    addon = bpy.context.preferences.addons.get(__name__)
    return addon.preferences if addon else None


def _vector(value, default):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        return default
    return tuple(max(-10000.0, min(10000.0, float(v))) for v in value)


def _safe_directory(value):
    if not value:
        raise ValueError("Configure an import/export directory in Blender add-on preferences.")
    directory = os.path.realpath(os.path.expanduser(bpy.path.abspath(value)))
    os.makedirs(directory, exist_ok=True)
    return directory


def _execute(command):
    operation = command.get("operation")
    if operation == "scene.inspect":
        scene = bpy.context.scene
        objects = [{
            "name": obj.name,
            "type": obj.type,
            "location": [round(float(v), 4) for v in obj.location],
            "rotation": [round(float(v), 4) for v in obj.rotation_euler],
            "scale": [round(float(v), 4) for v in obj.scale],
        } for obj in list(scene.objects)[:250]]
        return {"scene": scene.name, "blenderVersion": bpy.app.version_string, "objectCount": len(scene.objects), "objects": objects}

    if operation == "scene.create":
        primitive = command.get("primitive")
        name = str(command.get("name") or "Omini_Object").strip()
        if not SAFE_NAME.fullmatch(name):
            raise ValueError("Object name contains unsupported characters.")
        location = _vector(command.get("location"), (0.0, 0.0, 0.0))
        creators = {
            "CUBE": bpy.ops.mesh.primitive_cube_add,
            "UV_SPHERE": bpy.ops.mesh.primitive_uv_sphere_add,
            "CYLINDER": bpy.ops.mesh.primitive_cylinder_add,
            "CONE": bpy.ops.mesh.primitive_cone_add,
            "TORUS": bpy.ops.mesh.primitive_torus_add,
        }
        creator = creators.get(primitive)
        if creator is None:
            raise ValueError("Primitive type is not allowed.")
        creator(size=1.0, location=location)
        obj = bpy.context.object
        obj.name = name
        return {"created": obj.name, "type": obj.type, "location": list(obj.location)}

    if operation == "scene.transform":
        name = str(command.get("name") or "")
        if not SAFE_NAME.fullmatch(name):
            raise ValueError("Object name is invalid.")
        obj = bpy.data.objects.get(name)
        if obj is None:
            raise ValueError("Object was not found.")
        if "location" in command:
            obj.location = _vector(command["location"], tuple(obj.location))
        if "rotation" in command:
            obj.rotation_euler = _vector(command["rotation"], tuple(obj.rotation_euler))
        if "scale" in command:
            scale = command["scale"]
            if not isinstance(scale, (list, tuple)) or len(scale) != 3:
                raise ValueError("Scale must contain three values.")
            obj.scale = tuple(max(0.01, min(100.0, float(v))) for v in scale)
        return {"updated": obj.name, "location": list(obj.location), "rotation": list(obj.rotation_euler), "scale": list(obj.scale)}

    if operation == "mesh.validate":
        name = str(command.get("name") or "")
        obj = bpy.data.objects.get(name) if name else bpy.context.object
        if obj is None or obj.type != "MESH":
            raise ValueError("Choose a mesh object to validate.")
        mesh = obj.data
        return {
            "name": obj.name,
            "vertices": len(mesh.vertices),
            "edges": len(mesh.edges),
            "polygons": len(mesh.polygons),
            "hasFaces": len(mesh.polygons) > 0,
            "dimensions": [round(float(v), 4) for v in obj.dimensions],
        }

    if operation == "asset.export":
        prefs = _prefs()
        directory = _safe_directory(prefs.export_directory if prefs else "")
        filename = str(command.get("filename") or "omini_asset.glb")
        if not SAFE_FILE.fullmatch(filename):
            raise ValueError("Export filename must be a simple .glb filename.")
        if not bpy.context.selected_objects:
            raise ValueError("Select at least one object before exporting.")
        filepath = os.path.join(directory, filename)
        bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB", use_selection=True)
        return {"exported": filename, "directory": directory, "selectedObjects": len(bpy.context.selected_objects)}

    if operation == "asset.import":
        prefs = _prefs()
        directory = _safe_directory(prefs.import_directory if prefs else "")
        filename = str(command.get("filename") or "")
        if not SAFE_FILE.fullmatch(filename):
            raise ValueError("Import filename must be a simple .glb filename.")
        filepath = os.path.realpath(os.path.join(directory, filename))
        if os.path.commonpath([directory, filepath]) != directory or not os.path.isfile(filepath):
            raise ValueError("Import file must exist inside the configured import directory.")
        if os.path.getsize(filepath) > 100 * 1024 * 1024:
            raise ValueError("GLB exceeds the 100 MB import limit.")
        bpy.ops.import_scene.gltf(filepath=filepath)
        return {"imported": filename}

    raise ValueError("Operation is not in the Omini allowlist.")


class OMINI_Preferences(bpy.types.AddonPreferences):
    bl_idname = __name__
    bridge_token: StringProperty(name="Bridge token", subtype="PASSWORD")
    import_directory: StringProperty(name="Import directory", subtype="DIR_PATH")
    export_directory: StringProperty(name="Export directory", subtype="DIR_PATH")

    def draw(self, context):
        layout = self.layout
        layout.label(text="Local Omini bridge — listens on 127.0.0.1 only")
        layout.prop(self, "bridge_token")
        layout.prop(self, "import_directory")
        layout.prop(self, "export_directory")
        layout.label(text="Only named, validated operations are accepted; arbitrary Python is disabled.")


class OMINI_OT_bridge_status(bpy.types.Operator):
    bl_idname = "omini.bridge_status"
    bl_label = "Omini Bridge Status"

    def execute(self, context):
        self.report({"INFO"}, "Omini bridge listens on 127.0.0.1:43128 while this add-on is enabled.")
        return {"FINISHED"}


class OMINI_PT_bridge(bpy.types.Panel):
    bl_label = "Omini Safe Bridge"
    bl_idname = "OMINI_PT_safe_bridge"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Omini"

    def draw(self, context):
        self.layout.operator("omini.bridge_status", icon="LINKED")


class RequestHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/health":
            self._send(404, {"error": "Not found"})
            return
        self._send(200, {
            "connected": True,
            "service": "omini-blender-safe-bridge",
            "version": "0.1.0",
            "blenderVersion": BLENDER_VERSION,
            "tokenConfigured": bool(BRIDGE_TOKEN),
        })

    def do_POST(self):
        if self.path != "/v1/command":
            self._send(404, {"error": "Not found"})
            return
        if not BRIDGE_TOKEN or not hmac.compare_digest(BRIDGE_TOKEN, self.headers.get("X-Omini-Blender-Token", "")):
            self._send(401, {"error": "Blender bridge token is missing or incorrect."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 16384:
                raise ValueError("Request size is invalid.")
            command = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(command, dict):
                raise ValueError("Command must be a JSON object.")
        except Exception as exc:
            self._send(400, {"error": str(exc)})
            return
        if COMMANDS.qsize() >= 32:
            self._send(429, {"error": "Blender bridge queue is full; retry after the current operations finish."})
            return
        result = {"event": threading.Event(), "command": command, "result": None}
        COMMANDS.put(result)
        if not result["event"].wait(18):
            self._send(504, {"error": "Blender did not complete the operation before timeout."})
            return
        payload = result["result"] or {"error": "Blender operation failed."}
        self._send(200 if "error" not in payload else 400, payload)


def _process_commands():
    global BRIDGE_TOKEN
    prefs = _prefs()
    BRIDGE_TOKEN = prefs.bridge_token if prefs else ""
    for _ in range(8):
        try:
            item = COMMANDS.get_nowait()
        except queue.Empty:
            break
        try:
            item["result"] = _execute(item["command"])
        except Exception as exc:
            item["result"] = {"error": str(exc)[:300]}
        finally:
            item["event"].set()
            COMMANDS.task_done()
    return 0.05


def _start_server():
    global SERVER, SERVER_THREAD, BRIDGE_TOKEN, BLENDER_VERSION
    if SERVER is not None:
        return
    prefs = _prefs()
    BRIDGE_TOKEN = prefs.bridge_token if prefs else ""
    BLENDER_VERSION = bpy.app.version_string
    try:
        SERVER = ThreadingHTTPServer((HOST, PORT), RequestHandler)
        SERVER.daemon_threads = True
        SERVER_THREAD = threading.Thread(target=SERVER.serve_forever, name="OminiBlenderBridge", daemon=True)
        SERVER_THREAD.start()
        if not bpy.app.timers.is_registered(_process_commands):
            bpy.app.timers.register(_process_commands, first_interval=0.1)
        print("[Omini] Safe Blender bridge listening on 127.0.0.1:43128")
    except OSError as exc:
        SERVER = None
        print("[Omini] Could not start local bridge:", exc)


def _stop_server():
    global SERVER, SERVER_THREAD, BRIDGE_TOKEN
    if SERVER is not None:
        SERVER.shutdown()
        SERVER.server_close()
        SERVER = None
    SERVER_THREAD = None
    BRIDGE_TOKEN = ""
    if bpy.app.timers.is_registered(_process_commands):
        bpy.app.timers.unregister(_process_commands)


CLASSES = (OMINI_Preferences, OMINI_OT_bridge_status, OMINI_PT_bridge)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    _start_server()


def unregister():
    _stop_server()
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
