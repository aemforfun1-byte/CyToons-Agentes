#!/usr/bin/env python3
"""CyToons Estúdio — runner da Hark (fila encadeada pelo último quadro).

Uso:
  python3 rodar_pedido.py PEDIDO.json IMAGEM_CENA1 [--saida PASTA] [--parar-em-cada]
                          [--liberar NN] [--max-seg 100] [--url URL --codigo COD]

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


def ler_ponte():
    h = {"user-agent": "CyToons-Hark"}
    if os.environ.get("CYTOONS_CHAVE"):
        h["x-chave"] = os.environ["CYTOONS_CHAVE"]
    req = urllib.request.Request(PONTE, headers=h)
    return json.load(urllib.request.urlopen(req, timeout=20))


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
    ap.add_argument("pedido"); ap.add_argument("imagem")
    ap.add_argument("--saida"); ap.add_argument("--url"); ap.add_argument("--codigo")
    ap.add_argument("--parar-em-cada", action="store_true")
    ap.add_argument("--liberar", help="NN da cena conferida (ex.: 01)")
    ap.add_argument("--max-seg", type=int, default=100)
    a = ap.parse_args()
    T0 = time.time()
    ped = json.load(open(a.pedido))
    cenas = ped["cenas"]
    pasta = a.saida or os.path.join(os.path.dirname(os.path.abspath(a.pedido)), "saida")
    os.makedirs(pasta, exist_ok=True)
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
    for i, c in enumerate(cenas):
        n = f"{i+1:02d}"; v = f"{pasta}/cena{n}.mp4"; q = f"{pasta}/quadro{n}.png"
        if os.path.exists(v) and duracao(v) > 0:
            if a.parar_em_cada and not os.path.exists(f"{pasta}/ok_{n}"):
                relatorio(pasta, ped, cenas)
                print(f"CONFERIR cena {n}: abra {pasta}/cena{n}_grade.jpg" + (f" e {pasta}/trans{i:02d}-{n}.jpg" if i else "")
                      + f". Se ok: rode de novo com --liberar {n}"); return 2
            continue
        jf = f"{pasta}/job{n}"
        if os.path.exists(jf):
            jid = open(jf).read().strip()
        else:
            base = a.imagem if i == 0 else f"{pasta}/quadro{i:02d}.png"
            pr = (c.get("prompt_en") or "").strip()
            acao = (prefixo + pr) if pr else c.get("acao_pt", "")
            r = curl(*H, "-X", "POST", f"{url}/gerar", "-F", f"acao={acao}", "-F", f"imagem=@{base}",
                     "-F", f"duracao={dur}", "-F", f"formato={fmt}", "-F", f"semente={sem}", timeout=90)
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
                print(f"ERRO cena {n}: {st}"); os.remove(jf); return 1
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
    print(f"FIM: {len(cenas)} cenas em {pasta} (cena01.mp4 ...). Relatório: {pasta}/relatorio.md"); return 0


if __name__ == "__main__":
    sys.exit(main())
