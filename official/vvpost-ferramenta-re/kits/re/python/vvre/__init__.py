"""A ferramenta re no worker do VVBuilder: o oráculo de projeto (ext_oraculo.py), as rotas dele no serviço do projeto
(oraculo_servico.py, oraculo_recomp.py) e o MCP oraculo (oraculo_mcp.py).

O pacote não importa nada do worker ao abrir: o MCP roda no sandbox, sem o vvbuilder_worker. Quem registra a extensão
é o vvre_ext (o "modulo" do kit.json).
"""
