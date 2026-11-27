# Painel de Estudo

App pessoal para decidir o que estudar sem perder tempo. Ao abrir, mostra a sessão do dia:

1. **Revisão**: um exercício de um tema antigo, com repetição espaçada (2 → 7 → 21 → 45 → 90 → 180 dias; se não sair, volta daqui a 2 dias).
2. **Exercícios novos**: os próximos da fila da cadeira do dia (3 por defeito).

Plano atual: FEELE à segunda e quinta, MATE1 à terça e quarta, sexta e domingo livres, sábado com o guião de FEELE. Altera-se no separador **Plano**.

## Funcionalidades

- Fila por cadeira: um exercício por linha, com o sítio onde está (página da sebenta ou link do OneDrive).
- **Feito + revisão** guarda o exercício para voltar mais tarde como revisão.
- **Adiar** manda um exercício para o fim da fila; **Desfazer** em todas as ações.
- O dia só muda às 4h (configurável), para as sessões depois das aulas noturnas contarem no dia certo.
- Cadeiras arquivam-se no fim do semestre; as revisões delas continuam.
- Funciona sem internet e instala-se no ecrã principal do iPad (Partilhar → Adicionar ao ecrã principal).
- Sincronização opcional entre aparelhos através de um **gist secreto** da conta GitHub (token com a permissão *Gists: Read and write*). Sem servidor e sem custos.
- Cópia de segurança em ficheiro JSON (descarregar e importar).

## Estrutura

```
index.html            página e vistas
css/style.css         estilos (claro e escuro)
js/store.js           dados no aparelho + junção entre aparelhos
js/sync.js            sincronização com o gist
js/app.js             interface e regras (plano, fila, revisões)
sw.js                 funcionamento offline
manifest.webmanifest  instalação como app
icons/                ícones
```

## Publicar com GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
Fica em `https://lucaslopeslacerda.github.io/estudo/`.

Depois de alterar ficheiros, sobe o número em `CACHE` no `sw.js` para os aparelhos instalados receberem a versão nova.

## Pedir exercícios ao Gemini Notebook

Cada cadeira pode ter o link do seu notebook (Plano → Cadeiras → Editar). Na Fila, "Pedir exercícios ao Gemini" copia o guião com o tema e o número de exercícios e abre o notebook. A resposta, uma linha por exercício no formato `tema: ex. N | caderno, p. X`, cola-se de volta e entra na fila. O guião edita-se em Plano. Não há ligação automática porque o Gemini Notebook não tem API para contas pessoais.
