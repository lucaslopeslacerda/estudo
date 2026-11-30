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


## Plano da semana (calendário)

O Plano da semana é um **calendário do semestre**: todos os dias desde 1 de outubro de 2026 até ao fim de janeiro (o botão "Mais um mês" acrescenta meses), com a **semana atual em destaque** e o dia de hoje marcado. Cada dia mostra as cadeiras da rotina semanal, a tarefa fixa (★), o que planeaste e, nos dias que passaram, quantos exercícios e revisões fizeste (✓). Ao lado (por baixo, em ecrãs pequenos) fica o painel do dia escolhido: o que está planeado (com visto para marcar como feito), o campo **"O que vou estudar e quando"** (o quê, cadeira ou geral, dia, das… às…, repetir todas as semanas) e a rotina desse dia da semana (cadeiras, tarefa fixa, nº de exercícios). O calendário é universal: mostra todas as cadeiras, mesmo com uma cadeira em foco. O que planeaste para hoje aparece também no topo do Hoje.

## Cadeira em foco

No topo do menu lateral escolhes a **cadeira** (ou "Todas as cadeiras"). Com uma escolhida, o site todo fica centrado nela: o Hoje mostra a sessão dessa cadeira (mesmo que o plano da semana diga outra), a fila, as revisões, os contadores do menu, Aprender, Feynman, Criar material, Temas e a Conversa só mostram essa cadeira. Em "＋ Adicionar cadeira…" crias uma nova (sigla e nome), que fica logo em foco; os dias em que a estudas escolhem-se no Plano da semana. A escolha fica guardada só no aparelho.
## Menu

Menu lateral (no iPad ao alto e no telemóvel abre no botão **Menu**): **Estudar** — Hoje, Aprender um tema, Revisões, Fila de exercícios; **Ajuda da IA** — Conversa, Criar material; **Organizar** — Temas das cadeiras, Plano da semana, Definições. Os números ao lado de Revisões e Aprender são o que há para rever hoje.

## Exercícios misturados (intercalar)

Nas cadeiras com **Misturar temas: sim** (Plano da semana → Cadeiras; ligado por omissão nas de matemática, como MATE1), o ecrã Hoje junta os exercícios novos e revisões de **temas anteriores** (pelo menos metade do número de novos, de temas diferentes do que estás a estudar) numa só lista, **intercalados** — nunca dois seguidos do mesmo tema, se possível. Quando o cartão identifica o exercício (ex.: "Limites: ex. 3 | Caderno A, p. 4"), o tema fica escondido ("Ver o tema") para treinares a escolha do método. Se não houver revisões devidas, antecipa a próxima de outro tema. Base: Rohrer, Dedrick, Hartwig & Cheung (2020), ensaio com 787 alunos, 61% vs. 38%, d = 0,83.

## Explicar (método Feynman)

No menu, **Estudar → Explicar (Feynman)**. Escolhes um conceito (de um tema, com atalhos para os conceitos do plano) e dizes de 0 a 5 quanto achas que o percebes. Depois **explicas tu**, como a um colega que faltou à aula, sem jargão, **por escrito ou em áudio** (botão 🎙: gravas até 5 min, o Gemini transcreve e revês o texto antes de enviar; sem chave do Gemini usa o ditado do browser; podes juntar um esquema em foto). A IA aponta **uma falha de cada vez** — vago, palavra técnica a tapar a explicação, falta o mecanismo, causa e efeito trocados, errado, falta uma parte — citando as tuas palavras, com uma pergunta e onde ir ver na tua sebenta, **sem dar a resposta** (se encalhares, pedes uma pista maior). Repetes até ficar clara; cada versão tem notas de precisão, clareza, mecanismo e exemplos. Depois: **analogia e onde ela quebra** (opcional), **mini-exercício** do tipo do teste e, só no fim, a **explicação-modelo** para comparares, com a tua autoavaliação ao lado da nota final. As falhas vão para o caderno de erros do tema e, se o conceito estiver no plano, a revisão é agendada. Também se abre a partir dos conceitos em Aprender e do cartão "Explicar de memória" no Hoje.

Baseado no modo coach da skill [feynman-technique](https://github.com/guicortei/feynman-technique) (guicortei, MIT), com ideias da skill feynman-learning do OpenMAIC (matéria só para verificar factos; analogia e onde quebra; transferência) e do learnstack (diagnosticar vs. confirmar).

## IA

No menu, com a IA à escolha em Definições: **Gemini** (gratuito), **Claude** ou **ChatGPT** (pagos por utilização na API). A chave fica só no aparelho.

- **Programa**: temas de cada cadeira pela ordem da matéria (escritos à mão ou organizados pela IA a partir do programa), estado *Por começar / A estudar / Dominado*, data do teste e ritmo necessário (temas por semana). Cada tema liga aos exercícios do Gemini Notebook, ao Aprender e ao Material.
- **Conversa**: assistente do semestre que vê o plano, os temas, a fila e as revisões ("O que faço hoje?", "Plano até ao teste").
- **Material**: a partir de apontamentos, slides ou PDF gera um **guia de estudo**, **cartões + quiz + metas** ou um **mini-curso**. Tudo acaba em exercícios que vão para a fila com um toque; os cartões copiam-se para o Memo. O que se guarda sincroniza entre aparelhos.
- **Aprender** (método FASTER do learn-faster-kit + tutor do *teach*): por tema, a IA cria um **plano de 4–8 conceitos** e um **diagnóstico** de 6 perguntas (bases incluídas) para ver de onde partes. Cada sessão segue sempre a mesma ordem: **rever de memória** os conceitos do dia (explicar por palavras tuas ou mini-exercício) → **conceito novo** → **exercícios do tipo do teste** (aceita foto da resolução) → **erros**. "Terminar sessão" marca os conceitos aprendidos, agenda as revisões (1, 3, 7, 14, 30, 60, 90 dias), atualiza a cheat sheet, o nível (0–5) e o **caderno de erros**. **Mini-testes** de 6 perguntas medem o progresso (partida → último teste → meta). Os conceitos a rever aparecem no ecrã **Hoje**. **Matéria do Gemini Notebook:** ao começar um tema escolhes o caderno (o notebook de cada cadeira, ligado em Plano → Cadeiras, ou outros que juntes); o Painel copia um pedido pronto e abre o caderno, colas lá, e colas a resposta de volta. Essa matéria fica guardada no tema e todas as sessões, planos e mini-testes seguem a tua sebenta, com páginas. Escolhes também **quem ensina** cada tema (qualquer IA com chave em Definições). Não é automático porque o Gemini Notebook não tem API para contas pessoais. O tema fica *Dominado* com nível 4+ ou com todos os conceitos aprendidos e o último mini-teste na meta.

## Estrutura

```
index.html            página e vistas
css/style.css         estilos (claro e escuro)
js/store.js           dados no aparelho + junção entre aparelhos
js/sync.js            sincronização com o gist
js/app.js             interface e regras (plano, fila, revisões)
js/ia.js              ligação ao Claude, Gemini ou ChatGPT (igual no site de Matemática)
js/faster.js          método FASTER: conceitos, revisões espaçadas, diagnóstico, mini-testes
js/assistente.js      separador Assistente (programa, aprender, conversa, material)
sw.js                 funcionamento offline (rede primeiro, cópia guardada sem internet)
manifest.webmanifest  instalação como app
icons/                ícones
```

## Publicar com GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
Fica em `https://lucaslopeslacerda.github.io/estudo/`.

Depois de alterar ficheiros, sobe o número em `CACHE` no `sw.js` e o `?v=` dos ficheiros no `index.html` (e o texto da versão em Definições), para os aparelhos receberem logo a versão nova.

## Pedir exercícios ao Gemini Notebook

Cada cadeira pode ter o link do seu notebook (Plano → Cadeiras → Editar). Na Fila, "Pedir exercícios ao Gemini" copia o guião com o tema e o número de exercícios e abre o notebook. A resposta, uma linha por exercício no formato `tema: ex. N | caderno, p. X`, cola-se de volta e entra na fila. O guião edita-se em Plano. Não há ligação automática porque o Gemini Notebook não tem API para contas pessoais.
