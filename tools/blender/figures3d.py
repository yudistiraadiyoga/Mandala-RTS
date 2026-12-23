"""Tokoh sejarah dua faksi pertama untuk potret 3D. id sama dengan game/src/data/figures.js.

Tidak ada potret sezaman yang bisa ditiru untuk sebagian besar tokoh ini, jadi wajahnya rekaan menurut zaman dan kawasan.
hat: makuta, jamang, ikat, gelung, eboshi, kabuto. body: jubah atau zirah. Angka lain menimpa nilai acak di Face.
"""
FIGURES = {
    'majapahit': {
        'wikramawardhana': dict(hat='makuta', age=.65, moustache=.8, beard=.35),
        'suhita': dict(hat='makuta', female=True, age=.15),
        'kertawijaya': dict(hat='makuta', age=.55, moustache=.6, beard=0),
        'rajasawardhana': dict(hat='makuta', age=.45, moustache=.4, beard=0),
        'girisawardhana': dict(hat='makuta', age=.35, moustache=0, beard=0),
        'singhawikramawardhana': dict(hat='makuta', age=.5, moustache=.7, beard=.4),
        'girindrawardhana': dict(hat='makuta', age=.4, moustache=.8, beard=0),
        'radengajah': dict(hat='jamang', body='zirah', age=.35, moustache=.9, beard=0, scar=.1),
    },
    'ashikaga': {
        'yoshimitsu': dict(hat='eboshi', age=.6, moustache=.6, beard=.5),
        'yoshimochi': dict(hat='eboshi', age=.4, moustache=.5, beard=.3),
        'yoshikazu': dict(hat='eboshi', age=.0, moustache=0, beard=0, stubble=0),
        'yoshinori': dict(hat='eboshi', age=.45, moustache=.7, beard=.2),
        'yoshikatsu': dict(hat='eboshi', age=.0, moustache=0, beard=0, stubble=0),
        'yoshimasa': dict(hat='eboshi', age=.4, moustache=.5, beard=.4),
        'yoshihisa': dict(hat='eboshi', age=.1, moustache=0, beard=0),
        'mitsumoto': dict(hat='kabuto', body='zirah', age=.4, moustache=.6, beard=0),
        'mitsuie': dict(hat='kabuto', body='zirah', age=.6, moustache=.8, beard=.6),
        'mitsusuke': dict(hat='kabuto', body='zirah', age=.55, moustache=.9, beard=.3, scar=.4),
        'zeami': dict(hat='eboshi', age=.6, moustache=0, beard=.3),
        'sesshu': dict(hat='', age=.85, moustache=.3, beard=.5),
    },
}
GENERIC = {'majapahit': ('jamang', 6), 'ashikaga': ('kabuto', 6)}  # panglima tanpa catatan sejarah: umum_0..5
