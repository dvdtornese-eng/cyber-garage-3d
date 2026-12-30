"""Veste un corpo MakeHuman e gli porta movimenti liberi, su uno scheletro solo di 53 ossa. Serve il modulo bpy.

Uso: python porta_movimenti.py --corpi CARTELLA --movimenti ELENCO.json --genere m|f --maglia tshirt --capelli short04
                               --uscita personaggio.glb [--triangoli 14000]

CARTELLA contiene base_body.glb, base_body.joints.json, clothing_<nome>.glb e hair_<nome>.glb, tutti sullo stesso scheletro.
ELENCO.json: {"percorso/libreria.glb": {"Nome nella libreria": "nome nel gioco"}}; i percorsi partono dalla sua cartella.
"""
import argparse, json, os, time
import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
p = argparse.ArgumentParser()
for nome_arg in ('corpi', 'movimenti', 'genere', 'maglia', 'capelli', 'uscita'):
    p.add_argument('--' + nome_arg, required=True)
p.add_argument('--triangoli', type=int, default=14000)
a = p.parse_args()
CC, genere, maglia, capelli, uscita, nome = a.corpi, a.genere, a.maglia, a.capelli, a.uscita, os.path.basename(a.uscita)
radice = os.path.dirname(os.path.abspath(a.movimenti))
CLIP = {os.path.join(radice, f): c for f, c in json.load(open(a.movimenti)).items()}

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
J = json.load(open(CC+'/base_body.joints.json'))
PESI = {('gender_female' if genere=='f' else 'gender_male'): 1.0}
if genere=='m': PESI.update(height_tall=0.3, muscle_max=0.1)

def importa(p):
    prima = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p)
    return [o for o in bpy.data.objects if o not in prima]

def applica_morph(o):
    k = o.data.shape_keys
    if not k: return
    base = [v.co.copy() for v in k.key_blocks[0].data]; fin = [c.copy() for c in base]
    for n,w in PESI.items():
        kb = k.key_blocks.get(n)
        if kb:
            for i,d in enumerate(kb.data): fin[i] += (d.co - base[i])*w
    o.shape_key_clear()
    for v,c in zip(o.data.vertices, fin): v.co = c

nuovi = importa(CC+'/base_body.glb')
arm = next(o for o in nuovi if o.type=='ARMATURE')
corpo = [o for o in nuovi if o.type=='MESH' and o.parent is not None]
for o in nuovi:
    if o.type=='MESH' and o not in corpo: bpy.data.objects.remove(o)
for o in list(corpo):
    if o.name.startswith(('Tongue','Teeth','Eyelashes')): corpo.remove(o); bpy.data.objects.remove(o)
vestiti = []
for f in [f'clothing_{maglia}', 'clothing_jeans', 'clothing_shoes', f'hair_{capelli}']:
    n = importa(f'{CC}/{f}.glb'); a2 = next(o for o in n if o.type=='ARMATURE')
    for o in n:
        if o.type=='MESH' and o.parent is not None:
            mw = o.matrix_world.copy(); o.parent = arm; o.matrix_world = mw
            for m in o.modifiers:
                if m.type=='ARMATURE': m.object = arm
            vestiti.append(o)
    for o in n:
        if o not in vestiti: bpy.data.objects.remove(o)
for o in corpo+vestiti: applica_morph(o)

# giunti spostati secondo gli stessi morph (coordinate glTF -> Blender)
def g2b(v): return Vector((v[0], -v[2], v[1]))
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
inv = arm.matrix_world.inverted().to_3x3()
for b in arm.data.edit_bones: b.use_connect = False
for b in arm.data.edit_bones:
    d = Vector((0,0,0))
    for n,w in PESI.items():
        m = J['morphs'].get(n, {}); m = m.get('bones', m)
        if b.name in m: d += g2b(m[b.name])*w
    d = inv @ d; b.head += d; b.tail += d
bpy.ops.object.mode_set(mode='OBJECT')

# piedi a terra
bpy.context.view_layer.update()
zmin = min((o.matrix_world @ v.co).z for o in vestiti if 'shoes' in o.name.lower() for v in o.data.vertices)
arm.location.z -= zmin; bpy.context.view_layer.update()

# toglie il corpo coperto dai vestiti
def tri(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
prima_tri = sum(map(tri, corpo+vestiti))
verts, facce, off = [], [], 0
for o in vestiti:
    if 'Hair' in o.name: continue
    verts += [o.matrix_world @ v.co for v in o.data.vertices]
    facce += [[off+i for i in p.vertices] for p in o.data.polygons]; off += len(o.data.vertices)
bvh = BVHTree.FromPolygons(verts, facce)
body = max(corpo, key=lambda o: len(o.data.vertices))
bm = bmesh.new(); bm.from_mesh(body.data); bm.normal_update()
mw = body.matrix_world; nm = mw.to_3x3()
coperti = {v.index for v in bm.verts if bvh.ray_cast(mw@v.co - (nm@v.normal)*0.005, (nm@v.normal).normalized(), 0.05)[0] is not None}
via = [f for f in bm.faces if all(v.index in coperti for v in f.verts)]
bmesh.ops.delete(bm, geom=via, context='FACES'); bm.to_mesh(body.data); bm.free()
dopo_coperti = sum(map(tri, corpo+vestiti))
# decimazione
def decima(o, rapporto):
    m = o.modifiers.new('d','DECIMATE'); m.ratio = rapporto; m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)
decima(body, min(1, 7000/max(1,tri(body))))
for o in vestiti:
    if 'shoes' in o.name.lower(): decima(o, min(1,1000/tri(o)))
for o in corpo:
    if o.name.startswith('Eyes'): decima(o, 0.35)
# il resto del taglio va ai vestiti: volto e mani si toccano per ultimi
stoffe = [o for o in vestiti if 'hair' not in o.name.lower() and 'shoes' not in o.name.lower()]
di_troppo = sum(map(tri, corpo+vestiti)) - a.triangoli
if di_troppo > 0:
    totale = sum(map(tri, stoffe))
    for o in stoffe: decima(o, max(0.35, 1 - 1.05*di_troppo/totale))
finali = sum(map(tri, corpo+vestiti))
print('TRI', nome, 'iniziali', prima_tri, 'senza coperti', dopo_coperti, 'finali', finali, {o.name: tri(o) for o in corpo+vestiti})
for img in bpy.data.images:
    if img.size[0] > 512: img.scale(512, max(1,int(img.size[1]*512/img.size[0])))

# ---------------- retargeting
ossa = []
def visita(b): ossa.append(b.name); [visita(c) for c in b.children]
[visita(b) for b in arm.data.bones if not b.parent]
def figlio(n):
    lato = n[-2:]
    for base, c in (('upperarm','lowerarm'),('lowerarm','hand'),('thigh','calf'),('calf','foot'),('foot','ball')):
        if n.startswith(base): return c+lato
    for d in ('index','middle','ring','pinky','thumb'):
        if n.startswith(d) and n[-4:-2] in ('01','02'): return f'{d}_0{int(n[-3])+1}{lato}'
    return None
def mappa(src):  # nomi sorgente, senza badare alle maiuscole (Head/head, root/Root)
    low = {b.name.lower(): b.name for b in src.data.bones}
    return lambda n: low.get(n.lower())
def testa(a, n): return a.matrix_world @ a.data.bones[n].head_local
def rot(m): return m.to_3x3().normalized()
def telaio(a, h, m, i, p):
    x = (testa(a,m)-testa(a,h)).normalized(); y = testa(a,i)-testa(a,p); y = (y - x*x.dot(y)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()
rest_t = {n: arm.data.bones[n].matrix_local.copy() for n in ossa}
Mw = arm.matrix_world.copy(); Rw = rot(Mw)
traccia_tempo = time.time(); fatti = []
for file, scelte in CLIP.items():
    az_prima = set(bpy.data.actions)
    n = importa(file); src = next(o for o in n if o.type=='ARMATURE'); S = mappa(src)
    if src.animation_data:
        for t in list(src.animation_data.nla_tracks): src.animation_data.nla_tracks.remove(t)
    bpy.context.view_layer.update()
    A = {}
    for b in ossa:
        A[b] = Matrix.Identity(3)
        if b.startswith('hand'):
            l = b[-2:]; args = (b, 'middle_01'+l, 'index_01'+l, 'pinky_01'+l)
            A[b] = telaio(src, *map(S,args)) @ telaio(arm, *args).inverted()
        else:
            c = figlio(b)
            if c is None and b.split('_')[0] in ('index','middle','ring','pinky','thumb'):
                c, b0 = b, f'{b[:-4]}{int(b[-3])-1:02d}{b[-2:]}'; dt = testa(arm,b)-testa(arm,b0); ds = testa(src,S(b))-testa(src,S(b0))
                A[b] = dt.rotation_difference(ds).to_matrix()
            elif c: A[b] = (testa(arm,c)-testa(arm,b)).rotation_difference(testa(src,S(c))-testa(src,S(b))).to_matrix()
    rs = {b: rot(src.matrix_world @ src.data.bones[S(b)].matrix_local) for b in ossa if S(b)}
    ps0 = testa(src, S('pelvis')); pt0 = testa(arm,'pelvis'); scala = pt0.z/ps0.z
    azioni = [a for a in bpy.data.actions if a not in az_prima]
    for voluta, mio in scelte.items():
        cand = [a for a in azioni if a.name == voluta or a.name.split('.')[0]==voluta or a.name.startswith(voluta+'_Armature')]
        if not cand: print('MANCA', voluta, [a.name for a in azioni][:60]); continue
        act = cand[0]; src.animation_data_create(); src.animation_data.action = act; src.animation_data.action_slot = act.slots[0]
        a0, a1 = (int(round(v)) for v in act.frame_range)
        campioni = []
        for f in range(a0, a1+1):
            bpy.context.scene.frame_set(f)
            D = {b: rot(src.matrix_world @ src.pose.bones[S(b)].matrix) @ rs[b].inverted() for b in rs}
            P = src.matrix_world @ src.pose.bones[S('pelvis')].head
            campioni.append((D, pt0 + (P-ps0)*scala))
        campioni_q = []
        for D, pel in campioni:
            M, basi = {}, {}
            for b in ossa:
                db = arm.data.bones[b]; p = db.parent
                rl = (rest_t[p.name].inverted() @ rest_t[b]) if p else rest_t[b]
                eredita = (M[p.name] @ rl) if p else rl
                if b in D:
                    R = Rw.inverted() @ (D[b] @ A[b] @ (Rw @ rot(rest_t[b])))
                else: R = rot(eredita)
                pos = eredita.to_translation() if b!='pelvis' else Mw.inverted() @ pel
                M[b] = Matrix.Translation(pos) @ R.to_4x4()
                basi[b] = eredita.inverted() @ M[b]
            campioni_q.append(basi)
        nuova = bpy.data.actions.new('T_'+mio); ad = arm.animation_data or arm.animation_data_create(); ad.action = nuova
        prec = {}
        for f, basi in enumerate(campioni_q):
            for b in ossa:
                if b=='Root': continue
                pb = arm.pose.bones[b]; pb.rotation_mode = 'QUATERNION'
                q = basi[b].to_quaternion()
                if b in prec: q.make_compatible(prec[b])
                prec[b] = q; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f)
                if b=='pelvis': pb.location = basi[b].to_translation(); pb.keyframe_insert('location', frame=f)
        ad.action = None; fatti.append((mio, nuova, len(campioni_q)))
    for o in n: bpy.data.objects.remove(o)
    for a in azioni: bpy.data.actions.remove(a)
for mio, az, nf in fatti:
    az.name = mio
    t = arm.animation_data.nla_tracks.new(); t.name = mio; s = t.strips.new(mio, 0, az); s.name = mio
print('RETARGET', len(fatti), 'clip in', round(time.time()-traccia_tempo,1), 's', {m: round((n-1)/30,2) for m,_,n in fatti})
bpy.context.scene.frame_set(0)
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.ops.export_scene.gltf(filepath=uscita, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
    export_force_sampling=True, export_optimize_animation_size=True, export_morph=False, export_image_format='WEBP', export_image_quality=80)
print('GLB', os.path.getsize(uscita)//1024, 'KB')
