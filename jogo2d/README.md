# Mais Trilha: A Floresta Corrompida

Protótipo Godot 4 baseado no prompt da experiência 2.5D. A cena inicial já tem:

- cenário panorâmico da cena 01;
- personagem controlável com A/D ou setas e salto com espaço;
- controles grandes para toque no celular;
- colisão de chão, câmera suave e transição entre os backgrounds disponíveis;
- estrutura de 18 cenas (`art/backgrounds/scene-01.png` até `scene-15.png`) para continuar o roteiro.

## Assets catalogados

Os cinco personagens fornecidos estão em `art/characters/`: `nivea.png`, `estagiario.png`, `motorista.png`, `casal.png` e `bruxa.png`. As imagens foram preservadas como referências de arte; a imagem da Nívea contém quatro poses na mesma prancha.

## Executar

Abra esta pasta no Godot 4 e execute `scenes/main.tscn`. Para exportar para navegador, use o preset HTML5/Web do Godot e publique o conteúdo exportado em uma hospedagem estática, como Cloudflare Pages.

O Godot não estava instalado no ambiente de desenvolvimento usado para preparar esta base, portanto a validação final de execução/exportação deve ser feita no editor Godot 4.
