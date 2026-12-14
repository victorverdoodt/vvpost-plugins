// Modelo de teste do vv-scad: duas partes, um parâmetro, uma âncora e um estado.
largura = 40;
aberto = false;
parte = "todas";

echo("vv:param", "largura", largura);
echo("vv:param", "aberto", aberto);
echo("vv:parte", "base");
echo("vv:parte", "tampa");
echo("vv:ancora", "furo", [largura / 2, 10, 5]);

module base() difference() { cube([largura, 20, 5]); translate([largura / 2, 10, -1]) cylinder(d = 4, h = 7, $fn = 24); }
module tampa() translate([0, 0, aberto ? 20 : 5]) cube([largura, 20, 2]);

if (parte == "todas" || parte == "base") base();
if (parte == "todas" || parte == "tampa") tampa();
