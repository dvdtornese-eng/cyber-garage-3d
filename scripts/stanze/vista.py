"""Il fuori di una finestra, ritagliato da un cielo: blender -b --factory-startup -P vista.py -- <cielo.hdr> <uscita.png> <gradi> <larghezza> <altezza>"""
import math
import sys

import bpy

cielo, uscita, gradi, largo, alto = sys.argv[sys.argv.index("--") + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True)
scena = bpy.context.scene
scena.render.engine = "CYCLES"
scena.cycles.samples = 16
scena.view_settings.view_transform = "Standard"
scena.render.resolution_x, scena.render.resolution_y = int(largo), int(alto)
scena.world = bpy.data.worlds.new("cielo")
scena.world.use_nodes = True
nodi, fili = scena.world.node_tree.nodes, scena.world.node_tree.links
foto = nodi.new("ShaderNodeTexEnvironment")
foto.image = bpy.data.images.load(cielo)
fili.new(foto.outputs[0], next(n for n in nodi if n.type == "BACKGROUND").inputs[0])
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.angle = math.radians(82)
camera.rotation_euler = (math.radians(97), 0, math.radians(float(gradi)))
scena.collection.objects.link(camera)
scena.camera = camera
scena.render.filepath = uscita
bpy.ops.render.render(write_still=True)
