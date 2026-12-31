import json,re
b=json.load(open('raw/bounds.json'));sk=json.load(open('raw/skel.json'))
old=open('../../src/grove.js').read();fields=old[old.index('FIELDS=['):].split(';\n')[0]
order=['d0a','d0b','d1a','d1b','d2a','d2b','d3a','d3b','d4a','d4b','d5a','d5b','d6','brush','cattail','grass','d7','s0','s1','s2','s3','dogwood','willow','reed','limb','bough']
rect={}
for i in range(6):
    for v in (0,1):rect[f'd{i}{"ab"[v]}']=(i*512,v*768,512,768)
for i,n in enumerate(['d6','d7','s0','s1','s2','s3']):rect[n]=(i*512,1536,512,768)
for i,n in enumerate(['dogwood','willow','cattail','grass','brush','reed','limb','bough']):rect[n]=(i%4*768,2304+i//4*384,768,384)
kind=lambda n:0 if n[0]=='d' and n!='dogwood' or n=='limb' else 1 if n[0]=='s' or n=='bough' else 2
bounds=[b[n] for n in order];cells=[[round(v/3072,6) for v in rect[n]]+[kind(n)] for n in order]
wood=[[[v for p in c for v in p] for c in sk[k]] for k in ['11','22','33','44','55','66','77','88']]
js=lambda x:json.dumps(x,separators=(',',':'))
src=open('tools/grove.tpl.js').read()
open('src/grove.js','w').write(src.replace('/*FIELDS*/','const '+fields+';').replace('/*BOUNDS*/','const bounds='+js(bounds)+';').replace('/*CELLS*/','const TREE_CELLS='+js(cells)+';').replace('/*WOOD*/','const TREE_WOOD='+js(wood)+';'))
