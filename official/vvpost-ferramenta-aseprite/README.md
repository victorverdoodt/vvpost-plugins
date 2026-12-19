# Aseprite AI Artist

O comando MCP aseprite_compile_grid usa o compilador de grades do [Aseprite AI Artist](https://github.com/with-pebbly/aseprite-ai-artist/tree/7f8e757), sob licença MIT. Funciona offline e não altera o desenho aberto.

Passe linhas como texto com quebras de linha e legenda como JSON. Exemplo de argumentos:

    {"linhas":".X.\nXXX\n.X.","legenda":"{\"X\":\"#FF8866\"}"}

O retorno contém ops para draw.batch a partir de (0,0). Pontos transparentes preservam o fundo. Confira as dimensões antes de enviar ops ao MCP original do Aseprite. O servidor e a extensão do Aseprite são instalados separadamente.
