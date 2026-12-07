#!/usr/bin/env python3
"""CyToons Estúdio — monitor da Hark (v0.5 + convites de testadores).

A Hark NÃO roda a fila: o Colab (célula 4, servidor v6) pega os pedidos da ponte e gera sozinho.
A Hark só liga o Colab, vigia a conexão e arquiva os pedidos no GitHub.

Uso (na Hark: shell com credentials=[{"provider":"cytoons-ponte"}]; fora: export CYTOONS_CHAVE=...):
  python3 monitor.py                 # checa ponte, túnel e fila; imprime uma linha de SITUAÇÃO
  python3 monitor.py --marcar-ligando  # se há pedido "novo" e o Colab está fora, marca "ligando" (o app mostra)
  python3 monitor.py --testadores     # só lista os pedidos de testadores pendentes (sai 3 se houver algum)
  python3 monitor.py --arquivar REPO   # grava pedidos/AAAA-MM-DD_<id>/pedido.json no clone REPO (git add/commit/push à parte)

Situações impressas na última linha (a Hark age conforme):
  OK                  Colab no ar; fila andando ou vazia.
  LIGAR_COLAB         há pedido esperando e o Colab não responde -> ligar o Colab (célula 1 e 4) pelo navegador.
  TUNEL_CAIU          a ponte tem endereço mas o /ping falha -> rodar a célula 4 de novo (ela reabre o túnel e avisa a ponte).
  PARADO              pedido "gerando" sem atualização há mais de 20 min -> conferir a aba do Colab.
  OCIOSO              nada na fila e Colab desligado (normal).
Nada pago: só a ponte (Worker Free) e o Colab do Antonio.
"""
import argparse, base64, datetime as dt, json, os, sys, urllib.request

PONTE = "https://cytoons-ponte.aemforfun1.workers.dev"
SP = dt.timezone(dt.timedelta(hours=-3))
LIMITE_IMG = 1024 * 1024  # imagens até 1 MB vão para o repo junto do pedido


def ponte(metodo, rota, dados=None, timeout=30):
    h = {"user-agent": "CyToons-Hark", "content-type": "application/json"}
    if os.environ.get("CYTOONS_CHAVE"):
        h["x-chave"] = os.environ["CYTOONS_CHAVE"]
    req = urllib.request.Request(PONTE + rota, method=metodo, headers=h,
                                 data=json.dumps(dados).encode() if dados is not None else None)
    return json.load(urllib.request.urlopen(req, timeout=timeout))


def ping(url, cod):
    try:
        req = urllib.request.Request(url.rstrip("/") + "/ping", headers={"x-codigo": cod, "user-agent": "CyToons-Hark"})
        return json.load(urllib.request.urlopen(req, timeout=20))
    except Exception:
        return None


def idade_min(iso):
    try:
        t = dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return (dt.datetime.now(dt.timezone.utc) - t).total_seconds() / 60
    except Exception:
        return 0


def arquivar(repo):
    """pedidos/AAAA-MM-DD_<id>/pedido.json (+ imagem até 1 MB). Sem segredos: a ponte não guarda chave nem código."""
    feitos = []
    for r in ponte("GET", "/pedidos?estado=todos").get("pedidos", []):
        if str(r.get("titulo", "")).startswith("TESTE"):
            continue  # pedidos de teste da ponte não vão para o repo
        dia = dt.datetime.fromisoformat(r["criado"].replace("Z", "+00:00")).astimezone(SP).strftime("%Y-%m-%d")
        pasta = os.path.join(repo, "pedidos", f"{dia}_{r['id']}")
        arq = os.path.join(pasta, "pedido.json")
        reg = ponte("GET", f"/pedido/{r['id']}")
        meta = {"id": reg["id"], "estado": reg["estado"], "criado": reg["criado"], "atualizado": reg["atualizado"],
                "videos": reg.get("videos", []), "filme": reg.get("filme", "")}
        dados = {**reg["pedido"], "_ponte": meta}
        dados.pop("colab", None)
        novo = json.dumps(dados, ensure_ascii=False, indent=1)
        if os.path.exists(arq) and open(arq).read() == novo:
            continue
        os.makedirs(pasta, exist_ok=True)
        open(arq, "w").write(novo)
        if reg.get("tem_imagem") and not any(f.startswith("cena01_base") for f in os.listdir(pasta)):
            im = ponte("GET", f"/pedido/{r['id']}/imagem", timeout=60)
            b = base64.b64decode(im.get("imagem_b64") or "")
            if 0 < len(b) <= LIMITE_IMG:
                ext = os.path.splitext(im.get("imagem_nome") or "x.jpg")[1] or ".jpg"
                open(os.path.join(pasta, "cena01_base" + ext), "wb").write(b)
            else:
                open(os.path.join(pasta, "IMAGEM_GRANDE.txt"), "w").write(
                    f"Imagem inicial com {len(b)//1024} KB: fica só na ponte (limite do repo: 1 MB).\n")
        feitos.append(os.path.relpath(pasta, repo))
    return feitos


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--marcar-ligando", action="store_true")
    ap.add_argument("--arquivar", metavar="REPO")
    ap.add_argument("--testadores", action="store_true")
    a = ap.parse_args()
    if a.testadores:
        fila = ponte("GET", "/pedidos?estado=novo,ligando").get("pedidos", [])
        t = [r for r in fila if r.get("convite")]
        for r in t:
            print(f"🧪 {r.get('testador') or r['convite']} · {r['id']} [{r['estado']}] · {r.get('titulo') or '(sem nome)'} · há {idade_min(r['criado']):.0f} min")
        print(f"TESTADORES_ESPERANDO: {len(t)}"); return 3 if t else 0
    try:
        colab = ponte("GET", "/colab")
    except Exception as e:
        print("SITUAÇÃO: PONTE_FORA", e); return 5
    fila = ponte("GET", "/pedidos?estado=novo,ligando,gerando").get("pedidos", [])
    url, cod = colab.get("url", ""), colab.get("codigo", "")
    p = ping(url, cod) if url else None
    print(f"Ponte: {url or '(sem endereço)'} · gravado {colab.get('hora','')}")
    print(f"Colab: {'🟢 no ar, servidor v%s, %s' % (p.get('versao'), p.get('gpu')) if p else '🔴 não responde'}")
    for r in fila:
        print(f"  pedido {r['id']} [{r['estado']}] {r.get('mensagem','')} · {r.get('titulo','')} · atualizado há {idade_min(r['atualizado']):.0f} min")
    testes = [r for r in fila if r.get("convite") and r["estado"] in ("novo", "ligando")]
    print(f"Testadores esperando: {len(testes)}" + ("".join(
        f"\n  🧪 {r.get('testador') or r['convite']} · {r['id']} · {r.get('titulo') or '(sem nome)'} · há {idade_min(r['criado']):.0f} min" for r in testes)))
    if a.arquivar:
        feitos = arquivar(a.arquivar)
        print("Arquivados:", ", ".join(feitos) if feitos else "nada novo")
    esperando = [r for r in fila if r["estado"] in ("novo", "ligando")]
    parados = [r for r in fila if r["estado"] == "gerando" and idade_min(r["atualizado"]) > 20]
    if p and p.get("versao", 0) < 6 and esperando:
        print("Aviso: servidor do Colab é anterior ao v6 (não tem fila). Rode a célula 4 nova ou use rodar_pedido.py --ponte ID.")
    if not p:
        if a.marcar_ligando:
            for r in esperando:
                if r["estado"] == "novo":
                    ponte("PATCH", f"/pedido/{r['id']}", {"estado": "ligando", "mensagem": "Hark ligando o Colab"})
        if esperando or parados:
            print("SITUAÇÃO: " + ("TUNEL_CAIU" if url and parados else "LIGAR_COLAB")); return 3
        print("SITUAÇÃO: OCIOSO"); return 0
    if parados:
        print("SITUAÇÃO: PARADO"); return 2
    print("SITUAÇÃO: OK"); return 0


if __name__ == "__main__":
    sys.exit(main())
