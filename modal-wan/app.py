# cytoons-wan — gerador de vídeo do CyToons Estúdio no Modal (substituto do Colab)
# Wan2.2-TI2V-5B (Diffusers) texto/imagem -> vídeo, 24 fps. GPU A10G, 1 container, scaledown 60 s.
# Contrato igual ao da ponte (o Worker cytoons-estudio-api usa com GERADOR=modal):
#   POST /pedido {pedido:{cenas:[{prompt_en, duracao?}], formato?, duracao?, semente?, passos?, resolucao?}, imagem_b64?}
#   GET  /pedido/{id}            -> {id, estado, cena, total, mensagem, videos:[{n,id}], filme}
#   GET  /pedido/{id}/video/{vid} -> MP4
#   GET  /convite/eu, GET /colab  -> estado do gerador
# Acesso: header x-modal-token == secret CYTOONS_MODAL_TOKEN (modal.Secret "cytoons-wan-token").
import base64, io, os, re, time, uuid
import modal

APP = "cytoons-wan"; MODELO = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"
app = modal.App(APP)
pesos = modal.Volume.from_name("cytoons-wan-pesos", create_if_missing=True)
saidas = modal.Volume.from_name("cytoons-wan-saidas", create_if_missing=True)
estado = modal.Dict.from_name("cytoons-wan-pedidos", create_if_missing=True)
segredo = modal.Secret.from_name("cytoons-wan-token")

img_gpu = (modal.Image.debian_slim(python_version="3.11").apt_install("ffmpeg")
    .pip_install("torch==2.5.1", "diffusers>=0.35", "transformers>=4.51", "accelerate", "sentencepiece",
                 "ftfy", "imageio[ffmpeg]", "pillow", "huggingface_hub[hf_transfer]")
    .env({"HF_HOME": "/pesos/hf", "HF_HUB_ENABLE_HF_TRANSFER": "1"}))
img_web = modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]")

NEG = "blurry, low quality, distorted, deformed, static, text, watermark, extra limbs"
RES = {"480p": {"h": (832, 480), "v": (480, 832)}, "720p": {"h": (1280, 704), "v": (704, 1280)}}

@app.function(image=img_gpu, volumes={"/pesos": pesos}, timeout=1800)  # só CPU: baixa os pesos uma vez
def baixar():
    from huggingface_hub import snapshot_download
    snapshot_download(MODELO, cache_dir="/pesos/hf/hub"); pesos.commit(); return "ok"

@app.cls(image=img_gpu, gpu="A10G", volumes={"/pesos": pesos, "/saidas": saidas},
         timeout=900, scaledown_window=60, max_containers=1)
class Wan:
    @modal.enter()
    def carregar(self):
        import torch
        from diffusers import WanImageToVideoPipeline, WanPipeline, AutoencoderKLWan
        vae = AutoencoderKLWan.from_pretrained(MODELO, subfolder="vae", torch_dtype=torch.float32)
        self.t2v = WanPipeline.from_pretrained(MODELO, vae=vae, torch_dtype=torch.bfloat16)
        self.t2v.enable_model_cpu_offload()  # 24 GB: texto (umt5) e transformer revezam na GPU
        self.i2v = WanImageToVideoPipeline(**self.t2v.components)
        self.i2v.enable_model_cpu_offload()

    @modal.method()
    def gerar(self, pid, n, prompt, seg=3.0, formato="h", res="480p", passos=30, semente=7, imagem_b64=None):
        import torch
        from diffusers.utils import export_to_video
        from PIL import Image
        t0 = time.time(); w, h = RES.get(res, RES["480p"])[formato]
        frames = max(5, int(round(seg * 24 / 4)) * 4 + 1)  # 4k+1 quadros
        kw = dict(prompt=prompt, negative_prompt=NEG, height=h, width=w, num_frames=frames,
                  num_inference_steps=passos, guidance_scale=5.0, generator=torch.Generator("cuda").manual_seed(semente))
        if imagem_b64:
            im = Image.open(io.BytesIO(base64.b64decode(imagem_b64))).convert("RGB")
            r = max(w / im.width, h / im.height); im = im.resize((round(im.width * r), round(im.height * r)))
            l, t = (im.width - w) // 2, (im.height - h) // 2; im = im.crop((l, t, l + w, t + h))
            out = self.i2v(image=im, **kw).frames[0]
        else:
            out = self.t2v(**kw).frames[0]
        vid = f"{pid}-c{n}"; os.makedirs("/saidas", exist_ok=True)
        export_to_video(out, f"/saidas/{vid}.mp4", fps=24); saidas.commit()
        return {"id": vid, "n": n, "segundos_gpu": round(time.time() - t0, 1), "quadros": frames, "w": w, "h": h}

@app.function(image=img_gpu, timeout=3600)
def rodar(pid):
    r = estado[pid]; ped = r["pedido"]; cenas = ped["cenas"]; wan = Wan()
    fmt = "v" if re.search(r"9:16|vertical", str(ped.get("formato", ""))) else "h"
    for i, c in enumerate(cenas):
        r.update(estado="gerando", cena=i + 1, mensagem=f"Gerando cena {i+1} de {len(cenas)}", atualizado=time.time()); estado[pid] = r
        seg = float(re.sub(r"[^0-9.]", "", str(c.get("duracao") or ped.get("duracao") or "3")) or 3)
        try:
            v = wan.gerar.remote(pid, i + 1, (c.get("prompt_en") or c.get("acao_pt") or "").strip(), min(seg, 5.0), fmt,
                                 ped.get("resolucao", "480p"), int(ped.get("passos", 30)), int(ped.get("semente", 7)),
                                 r.get("imagem_b64") if i == 0 else None)
        except Exception as e:
            r.update(estado="erro", mensagem=f"Falhou na cena {i+1}: {str(e)[:200]}"); estado[pid] = r; return
        r["videos"].append(v); estado[pid] = r
    r.update(estado="pronto", mensagem="Pronto", filme=r["videos"][-1]["id"] if len(cenas) == 1 else "", atualizado=time.time())
    estado[pid] = r

@app.function(image=img_web, secrets=[segredo], volumes={"/saidas": saidas}, max_containers=1, scaledown_window=60)
@modal.asgi_app()
def web():
    from fastapi import FastAPI, Request, HTTPException
    from fastapi.responses import FileResponse, JSONResponse
    api = FastAPI()
    def ok(req):
        if req.headers.get("x-modal-token") != os.environ["CYTOONS_MODAL_TOKEN"]: raise HTTPException(401, "token inválido")
    pub = lambda r: {k: v for k, v in r.items() if k != "imagem_b64"}
    @api.post("/pedido")
    async def novo(req: Request):
        ok(req); b = await req.json(); ped = b.get("pedido") or {}
        if not ped.get("cenas"): raise HTTPException(400, "pedido sem cenas")
        ped["cenas"] = ped["cenas"][:5]; pid = uuid.uuid4().hex[:12]
        r = {"id": pid, "estado": "novo", "criado": time.time(), "cena": 0, "total": len(ped["cenas"]), "mensagem": "Na fila",
             "videos": [], "filme": "", "tem_imagem": bool(b.get("imagem_b64")), "pedido": ped, "imagem_b64": b.get("imagem_b64")}
        estado[pid] = r; await rodar.spawn.aio(pid); return pub(r)
    @api.get("/pedido/{pid}")
    async def ver(pid: str, req: Request):
        ok(req)
        if pid not in estado: raise HTTPException(404, "pedido não existe")
        return pub(estado[pid])
    @api.get("/pedido/{pid}/video/{vid}")
    async def baixar_video(pid: str, vid: str, req: Request):
        ok(req)
        if not re.fullmatch(r"[a-z0-9]+-c\d+", vid) or not vid.startswith(pid): raise HTTPException(404, "vídeo não é deste pedido")
        saidas.reload(); f = f"/saidas/{vid}.mp4"
        if not os.path.exists(f): raise HTTPException(404, "vídeo ainda não existe")
        return FileResponse(f, media_type="video/mp4", filename=f"{vid}.mp4")
    @api.get("/convite/eu")
    async def eu(req: Request):
        ok(req); return {"nome": "admin (Modal)", "estudio_ligado": True, "gerador": "modal", "pedidos": []}
    @api.get("/colab")
    async def colab(req: Request):
        ok(req); return {"url": "modal", "gerador": "modal", "modelo": MODELO, "hora": time.time()}
    return api

@app.local_entrypoint()
def demo(imagem: str = "modal-wan/vovo-acordado.png", saida: str = "cydrak_demo.mp4", seg: float = 3.0, passos: int = 30):
    """Demo do Cydrak: gera 1 cena (imagem→vídeo) e salva o MP4 localmente (usado pelo GitHub Actions)."""
    b64 = base64.b64encode(open(imagem, "rb").read()).decode()
    prompt = ("The old friendly 3D cartoon dragon from the reference image, sitting in his cozy cave, slowly opens his eyes, "
              "smiles at the camera and puffs a small, cute burst of fire from his nose, warm cinematic lighting, gentle camera push-in")
    v = Wan().gerar.remote("demo", 1, prompt, seg, "h", "480p", passos, 7, b64)
    print(v)
    data = b"".join(saidas.read_file(f"{v['id']}.mp4"))
    open(saida, "wb").write(data); print("salvo", saida, len(data))
