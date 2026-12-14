"""Render de malhas pelo Blender sem tela (chamado pelo vv-blender; não rode direto).

blender -b --factory-startup -P render.py -- <json com os argumentos>
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

args = json.loads(sys.argv[sys.argv.index("--") + 1])

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

IMPORTA = {
    ".stl": lambda f: bpy.ops.wm.stl_import(filepath=f),
    ".obj": lambda f: bpy.ops.wm.obj_import(filepath=f),
    ".ply": lambda f: bpy.ops.wm.ply_import(filepath=f),
    ".glb": lambda f: bpy.ops.import_scene.gltf(filepath=f),
    ".gltf": lambda f: bpy.ops.import_scene.gltf(filepath=f),
}

objetos = []
for i, arq in enumerate(args["malhas"]):
    ext = os.path.splitext(arq)[1].lower()
    if ext not in IMPORTA:
        raise SystemExit(f"formato sem importador: {arq} (aceita {', '.join(sorted(IMPORTA))})")
    antes = set(bpy.data.objects)
    IMPORTA[ext](arq)
    novos = [o for o in bpy.data.objects if o not in antes and o.type == "MESH"]
    cor = args["cores"][i % len(args["cores"])]
    mat = bpy.data.materials.new(f"m{i}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    if args["estilo"] == "traco":
        # Traço: face branca chapada (emissão), só as linhas do Freestyle desenham a forma.
        nos = mat.node_tree.nodes
        nos.remove(bsdf)
        emis = nos.new("ShaderNodeEmission")
        emis.inputs["Color"].default_value = (1, 1, 1, 1)
        mat.node_tree.links.new(emis.outputs["Emission"], nos["Material Output"].inputs["Surface"])
    else:
        bsdf.inputs["Base Color"].default_value = (*cor, 1)
        bsdf.inputs["Roughness"].default_value = 0.55
    for o in novos:
        o.data.materials.clear()
        o.data.materials.append(mat)
    objetos += novos

if not objetos:
    raise SystemExit("nenhuma malha importada")

# Enquadramento: o envelope de tudo, a câmera no azimute e na elevação pedidos, a distância pelo tamanho.
cantos = [o.matrix_world @ Vector(c) for o in objetos for c in o.bound_box]
lo = Vector((min(c.x for c in cantos), min(c.y for c in cantos), min(c.z for c in cantos)))
hi = Vector((max(c.x for c in cantos), max(c.y for c in cantos), max(c.z for c in cantos)))
centro, raio = (lo + hi) / 2, max((hi - lo).length / 2, 1e-6)
az, el = math.radians(args["azimute"]), math.radians(args["elevacao"])
direcao = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))

cam_dados = bpy.data.cameras.new("cam")
w, h = args["tamanho"]
if args["ortho"]:
    cam_dados.type = "ORTHO"
    cam_dados.ortho_scale = raio * 2.2 * max(1, w / h)
else:
    cam_dados.lens = 50
cam = bpy.data.objects.new("cam", cam_dados)
cena.collection.objects.link(cam)
cam.location = centro + direcao * raio * (4.0 if not args["ortho"] else 4)
cam.rotation_euler = (centro - cam.location).to_track_quat("-Z", "Y").to_euler()
cam_dados.clip_end = raio * 20
cena.camera = cam

for nome, energia, desloc in (("chave", 4.0, (1, -1, 1.5)), ("preenche", 1.5, (-1.2, 0.8, 0.6))):
    luz = bpy.data.objects.new(nome, bpy.data.lights.new(nome, "SUN"))
    luz.data.energy = energia
    luz.rotation_euler = (-Vector(desloc)).to_track_quat("-Z", "Y").to_euler()
    cena.collection.objects.link(luz)

mundo = bpy.data.worlds.new("mundo")
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs["Color"].default_value = (1, 1, 1, 1)
mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
cena.world = mundo

# Cores como estão (sem o AgX/Filmic, que acinzenta o branco do fundo e das faces do traço).
cena.view_settings.view_transform = "Standard"
cena.view_settings.look = "None"
cena.render.engine = "CYCLES"
cena.cycles.device = "CPU"
cena.cycles.samples = args["amostras"]
cena.cycles.use_denoising = False
cena.cycles.seed = 0
cena.render.resolution_x, cena.render.resolution_y = w, h
cena.render.film_transparent = args["fundo"] == "transparente"
cena.render.image_settings.file_format = "PNG"
cena.render.filepath = os.path.abspath(args["saida"])

if args["estilo"] in ("traco", "cor+traco"):
    cena.render.use_freestyle = True
    cena.render.line_thickness_mode = "ABSOLUTE"
    cena.render.line_thickness = args["espessura"]
    fs = cena.view_layers[0].freestyle_settings
    conj = fs.linesets[0] if len(fs.linesets) else fs.linesets.new("linhas")
    if conj.linestyle is None:
        conj.linestyle = bpy.data.linestyles.new("traco")
    conj.select_by_visibility = True
    conj.select_silhouette = conj.select_border = conj.select_crease = True
    conj.linestyle.color = (0.08, 0.08, 0.08)
    conj.linestyle.thickness = args["espessura"]

bpy.ops.render.render(write_still=True)
print("VV-BLENDER " + json.dumps({"imagem": cena.render.filepath, "envelope": {"min": list(lo), "max": list(hi)}}))
