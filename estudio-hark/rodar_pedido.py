#!/usr/bin/env python3
"""CyToons Estúdio — runner da Hark (fila encadeada pelo último quadro).

RESERVA: desde a v0.5 o próprio Colab (célula 4, servidor v6) pega os pedidos da ponte e roda
sozinho. Use este runner só se a fila do Colab não estiver funcionando.

Uso:
  python3 rodar_pedido.py PEDIDO.json [IMAGEM_CENA1] [--saida PASTA] [--parar-em-cada]
                          [--liberar NN] [--max-seg 100] [--url URL --codigo COD]
  python3 rodar_pedido.py --ponte ID_DO_PEDIDO [--saida PASTA]   (lê o pedido da ponte e atualiza o estado lá)
- Sem IMAGEM (pedido v2 com imagem_inicial.modo=criar): cria a imagem da cena 1 pelo texto (/imagem).
- Cada cena pode ter "duracao" própria (v2); no fim junta tudo em filme.mp4.

- Sem --url/--codigo, lê o endereço na ponte (Worker cytoons-ponte).
  Na Hark: rode o shell com credentials=[{"provider":"cytoons-ponte"}] (a chave é
  injetada no caminho, nunca aparece no shell). Fora da Hark: export CYTOONS_CHAVE=...
- Retomável: rode de novo e ele continua de onde parou (cenaNN.mp4 prontos são pulados).
- --max-seg: sai com "PAUSA" depois de N segundos (o shell da Hark tem limite de 120 s).
- --parar-em-cada: depois de cada cena para com "CONFERIR"; a Hark abre a grade e,
  se estiver conforme, roda de novo com --liberar NN.
- Ao fim de cada cena grava cenaNN_grade.jpg (4 quadros), transNN-MM.jpg (último quadro
  da cena N | primeiro da N+1) e atualiza relatorio.md.
Nada pago: só o Colab do Antonio + ffmpeg local.
"""
import argparse, json, os, subprocess, sys, time, urllib.request

PONTE = "https://cytoons-ponte.aemforfun1.workers.dev/colab"
PERSONAGENS = [
    "Tonhão: camisa xadrez vermelha, bermuda cáqui, chinelo azul",
    "Pit: gata calico (tricolor)",
    "Malu: cachorra caramelo de 3 patas, coleira rosa",
]


def ponte(metodo="GET", rota="/colab", dados=None, timeout=30):
    h = {"user-agent": "CyToons-Hark", "content-type": "application/json"}
    if os.environ.get("CYTOONS_CHAVE"):
        h["x-chave"] = os.environ["CYTOONS_CHAVE"]
    req = urllib.request.Request(PONTE.rsplit("/colab", 1)[0] + rota, method=metodo, headers=h,
                                 data=json.dumps(dados).encode() if dados is not None else None)
    return json.load(urllib.request.urlopen(req, timeout=timeout))


def ler_ponte():
    return ponte("GET", "/colab")


PID = None
def marcar(**campos):
    """Atualiza o estado do pedido na ponte (só quando rodando com --ponte)."""
    if not PID:
        return
    try:
        ponte("PATCH", f"/pedido/{PID}", campos)
    except Exception as e:
        print("aviso: ponte não atualizou:", e)


def curl(*a, timeout=60):
    r = subprocess.run(["curl", "-s", "-m", str(timeout), *a], capture_output=True, text=True)
    return r.stdout


def ff(*a):
    subprocess.run(["ffmpeg", "-y", "-v", "error", *a], check=True)


def duracao(v):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", v],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def grade(video, saida):
    """4 quadros (início, 1/3, 2/3, fim) numa grade 2x2."""
    d = duracao(video)
    tmp = []
    for k, t in enumerate([0, d / 3, 2 * d / 3, max(0, d - 0.1)]):
        q = f"{saida}.q{k}.png"
        ff("-ss", f"{t:.2f}", "-i", video, "-frames:v", "1", q)
        tmp.append(q)
    ff(*sum([["-i", q] for q in tmp], []), "-filter_complex",
       "[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack", "-q:v", "3", saida)
    for q in tmp:
        os.remove(q)


def transicao(ultimo_png, video_seguinte, saida):
    """Último quadro da cena N ao lado do primeiro quadro da N+1."""
    p = saida + ".p.png"
    ff("-i", video_seguinte, "-frames:v", "1", p)
    ff("-i", ultimo_png, "-i", p, "-filter_complex", "[0]scale=-2:368[a];[1]scale=-2:368[b];[a][b]hstack",
       "-q:v", "3", saida)
    os.remove(p)


def relatorio(pasta, ped, cenas):
    L = [f"# Relatório — {ped.get('titulo') or 'pedido CyToons'}", "",
         f"Estilo: {ped.get('estilo','')} · formato: {ped.get('formato')} · duração: {ped.get('duracao')} · semente: {ped.get('semente')}",
         "", "Conferir em cada grade (antes de seguir):"] + [f"- [ ] {p}" for p in ped.get("personagens") or PERSONAGENS] + [""]
    for i, c in enumerate(cenas):
        n = f"{i+1:02d}"
        L += [f"## Cena {n}", f"- Ação (PT): {c.get('acao_pt','')}", f"- Prompt (EN): {c.get('prompt_en','')}"]
        if os.path.exists(f"{pasta}/cena{n}.mp4"):
            L += [f"- Vídeo: {pasta}/cena{n}.mp4", f"- Grade: {pasta}/cena{n}_grade.jpg"]
            if i > 0:
                L.append(f"- Transição: {pasta}/trans{i:02d}-{n}.jpg")
            L.append("- Liberada: " + ("sim" if os.path.exists(f"{pasta}/ok_{n}") else "aguardando conferência"))
        else:
            L.append("- (ainda não gerada)")
        L.append("")
    open(f"{pasta}/relatorio.md", "w").write("\n".join(L))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pedido", nargs="?"); ap.add_argument("imagem", nargs="?")
    ap.add_argument("--ponte", help="ID do pedido na ponte")
    ap.add_argument("--saida"); ap.add_argument("--url"); ap.add_argument("--codigo")
    ap.add_argument("--parar-em-cada", action="store_true")
    ap.add_argument("--liberar", help="NN da cena conferida (ex.: 01)")
    ap.add_argument("--max-seg", type=int, default=100)
    a = ap.parse_args()
    global PID
    T0 = time.time()
    if a.ponte:
        PID = a.ponte
        reg = ponte("GET", f"/pedido/{PID}")
        ped = reg["pedido"]
        pasta = a.saida or os.path.abspath(f"pedido_{PID}/saida")
        os.makedirs(pasta, exist_ok=True)
        json.dump(ped, open(os.path.join(os.path.dirname(pasta), "pedido.json"), "w"), ensure_ascii=False, indent=1)
        if reg.get("tem_imagem") and not a.imagem:
            import base64
            im = ponte("GET", f"/pedido/{PID}/imagem", timeout=60)
            a.imagem = f"{pasta}/cena01_base" + (os.path.splitext(im.get("imagem_nome") or "x.jpg")[1] or ".jpg")
            open(a.imagem, "wb").write(base64.b64decode(im["imagem_b64"]))
    else:
        if not a.pedido:
            ap.error("informe PEDIDO.json ou --ponte ID")
        ped = json.load(open(a.pedido))
        pasta = a.saida or os.path.join(os.path.dirname(os.path.abspath(a.pedido)), "saida")
        os.makedirs(pasta, exist_ok=True)
    cenas = ped["cenas"]
    if a.liberar:
        open(f"{pasta}/ok_{int(a.liberar):02d}", "w").write(time.strftime("%Y-%m-%d %H:%M"))
    url, cod = a.url, a.codigo
    if not url:
        p = ler_ponte(); url, cod = p.get("url"), p.get("codigo")
    if not url:
        print("SEM_COLAB: a ponte ainda não tem endereço (célula 4 não rodou)."); return 4
    url = url.rstrip("/"); H = ["-H", f"x-codigo: {cod}"]
    try:
        versao = json.loads(curl(*H, f"{url}/ping", timeout=20)).get("versao", 0)
    except Exception:
        print(f"COLAB_FORA: {url} não respondeu ao /ping."); return 4
    prefixo = "EN:" if versao >= 5 else ""  # servidor v4 ainda traduz tudo
    dur = ped.get("duracao", "Longo (5 s)"); fmt = ped.get("formato", "Rápido 16:9"); sem = str(ped.get("semente", 7))
    marcar(estado="gerando", total=len(cenas), mensagem="Preparando (reserva da Hark)")
    if not a.imagem:
        a.imagem = f"{pasta}/cena01_base.png"
        if not os.path.exists(a.imagem):
            ii = ped.get("imagem_inicial") or {}
            pr = (ii.get("prompt_en") or "").strip()
            texto = (prefixo + pr) if pr else (ii.get("descricao_pt") or cenas[0].get("acao_pt", ""))
            fimg = "Vertical 9:16 (Reels)" if "9:16" in fmt else "Horizontal 16:9"
            marcar(mensagem="Criando a imagem inicial")
            r = curl(*H, "-X", "POST", f"{url}/imagem", "-F", f"prompt={texto}", "-F", "estilo=Nenhum (só o meu texto)",
                     "-F", f"formato={fimg}", "-F", f"semente={sem}", timeout=60)
            try:
                iid = json.loads(r)["id"]
            except Exception:
                print(f"FALHA ao pedir a imagem inicial: {r[:300]}"); marcar(estado="erro", mensagem="falha na imagem inicial"); return 1
            while True:
                st = json.loads(curl(*H, f"{url}/status/{iid}", timeout=30) or "{}")
                if st.get("estado") == "pronto": break
                if st.get("estado") in ("erro", "não existe"):
                    print(f"ERRO imagem inicial: {st}"); marcar(estado="erro", mensagem=str(st.get("erro"))[:200]); return 1
                if time.time() - T0 > a.max_seg:
                    print("PAUSA imagem inicial. Rode de novo (a imagem será pedida outra vez)."); return 0
                time.sleep(10)
            curl(f"{url}/imagem/{iid}?codigo={cod}", "-o", a.imagem, timeout=60)
    for i, c in enumerate(cenas):
        n = f"{i+1:02d}"; v = f"{pasta}/cena{n}.mp4"; q = f"{pasta}/quadro{n}.png"
        if os.path.exists(v) and duracao(v) > 0:
            if a.parar_em_cada and not os.path.exists(f"{pasta}/ok_{n}"):
                relatorio(pasta, ped, cenas)
                print(f"CONFERIR cena {n}: abra {pasta}/cena{n}_grade.jpg" + (f" e {pasta}/trans{i:02d}-{n}.jpg" if i else "")
                      + f". Se ok: rode de novo com --liberar {n}"); return 2
            continue
        marcar(cena=i + 1, mensagem=f"Gerando cena {i+1} de {len(cenas)}")
        jf = f"{pasta}/job{n}"
        if os.path.exists(jf):
            jid = open(jf).read().strip()
        else:
            base = a.imagem if i == 0 else f"{pasta}/quadro{i:02d}.png"
            pr = (c.get("prompt_en") or "").strip()
            acao = (prefixo + pr) if pr else c.get("acao_pt", "")
            r = curl(*H, "-X", "POST", f"{url}/gerar", "-F", f"acao={acao}", "-F", f"imagem=@{base}",
                     "-F", f"duracao={c.get('duracao') or dur}", "-F", f"formato={fmt}", "-F", f"semente={sem}", timeout=90)
            try:
                jid = json.loads(r)["id"]
            except Exception:
                print(f"FALHA ao enviar cena {n}: {r[:300]}"); return 1
            open(jf, "w").write(jid)
        open(f"{pasta}/atual.txt", "w").write(f"{n} {jid}\n")
        while True:
            try:
                st = json.loads(curl(*H, f"{url}/status/{jid}", timeout=30))
            except Exception:
                st = {"estado": "sem resposta"}
            e = st.get("estado")
            if e == "pronto":
                break
            if e in ("erro", "não existe"):
                print(f"ERRO cena {n}: {st}"); os.remove(jf); marcar(estado="erro", mensagem=f"cena {n}: {st.get('erro','')}"[:200]); return 1
            if time.time() - T0 > a.max_seg:
                print(f"PAUSA cena {n} ({e}, {st.get('segundos','?')} s). Rode de novo para continuar."); return 0
            time.sleep(15)
        curl(f"{url}/video/{jid}?codigo={cod}", "-o", v, timeout=120)
        if duracao(v) <= 0:
            os.remove(v); print(f"DOWNLOAD RUIM cena {n}"); return 1
        curl(f"{url}/quadro/{jid}?codigo={cod}", "-o", q, timeout=60)
        grade(v, f"{pasta}/cena{n}_grade.jpg")
        if i > 0:
            transicao(f"{pasta}/quadro{i:02d}.png", v, f"{pasta}/trans{i:02d}-{n}.jpg")
        relatorio(pasta, ped, cenas)
        print(f"cena {n} pronta ({jid})")
        if a.parar_em_cada and not os.path.exists(f"{pasta}/ok_{n}"):
            print(f"CONFERIR cena {n}: abra {pasta}/cena{n}_grade.jpg; se ok, rode de novo com --liberar {n}"); return 2
    relatorio(pasta, ped, cenas)
    filme = f"{pasta}/filme.mp4"
    if len(cenas) > 1 and not os.path.exists(filme):
        lst = f"{pasta}/lista.txt"
        open(lst, "w").write("".join(f"file 'cena{k+1:02d}.mp4'\n" for k in range(len(cenas))))
        try:
            ff("-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", filme)
        except subprocess.CalledProcessError:
            ff("-f", "concat", "-safe", "0", "-i", lst, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", filme)
    marcar(estado="pronto", cena=len(cenas), mensagem="Pronto (a Hark manda os arquivos no chat)")
    print(f"FIM: {len(cenas)} cenas em {pasta} (cena01.mp4 ...). Relatório: {pasta}/relatorio.md"); return 0


if __name__ == "__main__":
    sys.exit(main())
