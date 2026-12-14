# Ferramenta Mídia

Medir, ler e narrar mídia no worker do VVBuilder, sem rede. É uma **ferramenta**: não sabe o que é um vídeo bom, só
mede, lê e fala. O MCP `midia` do worker usa estas ferramentas quando a camada está na imagem, e kits como o de vídeo a
usam pela regra deles.

Com o plugin instalado, a aba **Instalação** do VVBuilder no VVPost oferece a camada `midia`. Marcada, a próxima subida a
monta sobre a imagem do worker. Pelo terminal: `vvpost vvbuilder containers kits --use midia`.

## O que vem na camada

| Comando | Faz |
| --- | --- |
| `ffmpeg`, `ffprobe` | Converte, corta e mede vídeo e áudio |
| `tesseract quadro.png - -l por+eng --psm 11` | Lê o texto de uma imagem (português e inglês) |
| `vv-transcrever --idioma pt arquivo` | Transcreve a fala com o faster-whisper (modelo `small`, CPU), offline |
| `vv-falar --texto roteiro.txt --saida fala.wav` | Narração offline com o Piper (voz `pt_BR-faber-medium`) |
| `/opt/video/bin/python` | Python com Pillow, NumPy, SciPy e OpenCV para analisar quadros e áudio |

A montagem confere a cadeia toda: gera uma fala curta, transcreve, mede com o `ffprobe` e confere o idioma do
`tesseract`.
