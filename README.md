# Mix de Catálogos

Addon central para **Stremio** e **Nuvio** que junta vários catálogos num só (`hub.js`):

| Secção | O que tem | De onde vem o código |
|---|---|---|
| 🎄 Especial da Época | Catálogos sazonais que mudam sozinhos com a data e o país | `index.js`, `lib/`, `data/` |
| 🔥 Popular, Tendências e mais | **Popular**, **Em Tendência**, **Mais Bem Avaliados**, **Por Ano** e **Por Língua** (filmes e séries) | `lib/tmdb-catalogs.js` |
| 🎬 Sagas e Coleções | As 150 sagas, no Descobrir e (as que escolheres) no início | `modules/sagas` |
| 🤼 Desporto de Luta | Eventos WWE, AEW, TNA e UFC, e combates de boxe por ano, com fichas e streams | `modules/wrestling` |

- **Popular, Em Tendência e Mais Bem Avaliados** têm categorias (Ação, Comédia, Terror, Novela…) no filtro do Descobrir. Sem categoria escolhida, mostram tudo e aparecem no início.
- A página de configuração muda toda de língua na hora quando se escolhe outra (textos em `lib/hub-page-i18n.js`). Ao fundo tem um mosaico de posters populares com o símbolo do addon pelo meio.
- `/configure` tem **Geral** em cima (língua, faixa etária e chave do TMDB, comuns a todas as secções) e um **separador por secção**: Épocas, Popular e mais, Sagas, Desporto de Luta e Documentários. Cada secção liga e desliga no seu separador. Por defeito, o ecrã inicial tem a Especial da Época, todas as filas de filmes, todas as de séries, as sagas, "Documentários · Destaques" (10 por dia, filmes e séries do último ano) e, por fim, "Desporto de Luta · Destaques" (os 12 mais recentes, com 3 lugares para o UFC e 3 para o boxe). Em Geral escolhe-se também a **ordem das filas do ecrã inicial** (os filmes e as séries de cada fila ordenam-se em separado, e cada saga e cada catálogo de luta marcados para o início têm a sua fila) e a **ordem dos separadores no Descobrir** (Filmes, Séries, Sagas, Animações, Desporto de Luta e Documentários).
- **Desporto de Luta:** o separador próprio do Wrestling (dentro do módulo chama-se "Fight") aparece com o nome na língua escolhida: Desporto de Luta, Combat Sports, Deportes de Combate, Sports de Combat, Sport da Combattimento ou Kampfsport. Sem configuração, segue a língua da app. O conteúdo também segue a língua escolhida (`lib/fight-i18n.js`): nomes dos catálogos, filtros, géneros, rótulos das fichas (Data, Promoção, Estado…), datas por extenso e textos dos streams. O módulo continua só em português; o Mix traduz à saída e, ao pedir um catálogo com filtro, volta a pô-lo em português. Os nomes dos eventos e os resumos vêm do TMDB como estão (muitos em inglês).
- **Boxe:** no Desporto de Luta, "Boxe · Top 10 de sempre" tem os 10 combates mais lendários da história, escolhidos à mão (Ali vs. Frazier I, Rumble in the Jungle, Thrilla in Manila, Hagler vs. Hearns…), porque no TMDB os combates quase não têm votos. "Boxe · Brevemente" tem os combates agendados para os próximos 12 meses, por ordem de data, tenham ou não ID IMDb (que só costuma aparecer perto da data); depois do combate, só ficam em "Por ano" os que o tiverem. "Boxe · Por ano" tem os combates de boxe do TMDB já realizados e com ID IMDb (os de hoje e os agendados estão só no Brevemente), uma pasta por ano. A lista faz-se na atualização diária (`npm run update:wrestling`): procura pelos nomes dos pugilistas e pelos promotores de boxe, e confirma combate a combate que é boxe (sem MMA, kickboxing nem outros desportos). A lista guarda todos os combates encontrados (cerca de 830), mas só mostra os que têm ID IMDb (cerca de 330), porque sem ele os addons de streams não encontram nada. Cada atualização volta a ler o ID IMDb no TMDB e procura os que faltam na lista pública de títulos do IMDb (`modules/wrestling/lib/imdbdataset.js`: os dois pugilistas, o mesmo ano e o mesmo número de desforra, sem pesagens nem conferências de imprensa) e no Cinemeta. Information courtesy of IMDb (https://www.imdb.com). Used with permission. Assim, os combates que o ganham aparecem sozinhos. O Top 10 segue uma lista mais longa de combates lendários e mostra os 10 primeiros com ID IMDb.
- **Ecrã inicial (Sagas e Desporto de Luta):** na configuração escolhes que sagas e que catálogos de luta aparecem também como filas no início. Esses ficam com o filtro opcional, e o Nuvio junta "Todos os géneros". Os outros ficam só no Descobrir, com o filtro obrigatório e "Todos" em primeiro lugar (nos "Por ano", o ano atual). O Nuvio só mostra "Todos os géneros" quando o filtro é opcional, e só põe no início os catálogos com filtro opcional, por isso as duas coisas andam juntas.
- **Rotação diária das filas do início** (`lib/rotation.js`): na Especial da Época, em Popular, Em Tendência e Mais Bem Avaliados e nos catálogos de luta marcados para o início, a 1.ª página (sem género) tem só **10 títulos do dia**. São escolhidos entre os primeiros da lista: 100 na Especial da Época, as 2 primeiras páginas do TMDB (até 40) nos do TMDB, a 1.ª página nos de luta. A escolha muda à meia-noite do país e não repete os do dia anterior. As páginas seguintes trazem o resto da lista, sem repetir esses 10, por isso o Descobrir continua a mostrar tudo. Com género ou categoria escolhidos, a lista é a normal. As Sagas não rodam.
- **Faixa etária** (sem restrição, até 6, 12 ou 16 anos): nas Épocas usa a classificação etária do país (ou dos EUA), guardada pelo `npm run update` quando corre com `TMDB_API_KEY`. Sem essa informação, estima pelos géneros. Em Popular e mais (incluindo o Top 10), nos filmes usa a classificação dos EUA e, como o TMDB deixa passar filmes sem classificação nos EUA, também os géneros: até 6 anos só Família e Animação, sem Terror, Thriller, Crime nem Guerra; até 12, sem Terror nem Thriller. Nas séries, as categorias Infantil e Família e a classificação dos EUA (até TV-G, TV-PG ou TV-14). Nos Documentários, até 12 anos saem do filtro os temas Holocausto, Crime Real, Seitas e Serviços de Emergência, e até 6 só ficam os temas para crianças (Espaço, Natureza, Dinossauros, Ciência, Aviação e Arte), com documentários marcados como de família. No Desporto de Luta, até 12 anos não aparecem o UFC nem o boxe, e até 6 não aparece o separador. Nas Sagas, cada título usa a classificação etária do país (senão a dos EUA), guardada em `data/sagas-tmdb.json` pelo `npm run update` (ou só as Sagas: `node tools/update.js --sagas`).
- Os nomes dos catálogos nunca dizem de onde vêm os dados. A única referência ao TMDB é a frase obrigatória no fundo da página de configuração.
- **A chave do TMDB é obrigatória.** Na configuração, o link, "Instalar" e "Copiar" só ficam ativos depois de a chave ser validada (valida-se sozinha ao escrever). Sem chave no link, o manifest não tem catálogos e a app pede para configurar. Com ela, tudo o que o addon mostra vem do TMDB: catálogos Popular e mais, nomes na língua escolhida e posters (Épocas e Sagas, guardados pelo `npm run update`), e temporadas e episódios do Desporto de Luta.
- **Fichas** (`lib/tmdb-meta.js`): o Mix dá a ficha de qualquer filme ou série (IDs `tt…`), por esta ordem: os eventos de luta, do módulo de Wrestling; os restantes, do **TMDB** na língua escolhida (título, resumo, géneros, elenco, trailer, imagens e, nas séries, temporadas e episódios `tt…:temporada:episódio`); e, se o TMDB não tiver o título, do **Cinemeta**. Assim funciona mesmo sem o Cinemeta instalado na app. As fichas ficam em memória durante 6 horas.
- **Descobrir com a base toda do TMDB:** com categoria escolhida, ou a seguir aos 10 do dia, cada fila (Minisséries, Família, Comédias, Por Ano, Por Língua, Catálogo Completo…) percorre toda a base do TMDB que lhe corresponde: cada pedido da app é uma página do TMDB. Os títulos que o TMDB repete entre páginas são tirados. Tudo vem do TMDB na hora (cache de 3 horas), por isso o que o TMDB acrescenta aparece sozinho.
- **Top 10 Hoje:** os 10 mais vistos do dia no TMDB, só com o que já se pode ver em casa. Nos Filmes, os que já saíram em digital, DVD/Blu-ray ou TV em algum país (os que só estão nas salas ficam no Nos Cinemas; os filmes com mais de um ano contam como lançados). Nas Séries, as que já estrearam.
- **Acabados de Chegar:** só o que já se pode ver em casa. Nos Filmes, aqueles cuja primeira saída em streaming, venda digital ou DVD/Blu-ray (seja em que país for) foi nos últimos 30 dias, estreados há menos de um ano. Nas Séries, as estreadas nos últimos 30 dias que já estão disponíveis em streaming ou compra digital no país escolhido.
- **Nos Cinemas:** os filmes cuja primeira estreia nos cinemas (seja em que país for) foi nas últimas 6 semanas e que ainda não saíram em digital nem em disco em lado nenhum.
- **Brevemente:** nos Filmes, os que ainda não estrearam em lado nenhum: primeiro os que vão estrear nos cinemas nos próximos 6 meses, depois os restantes por estrear (ex.: os que saem logo em streaming). **Os três catálogos de filmes usam a primeira data de cada tipo de lançamento, seja em que país for**, para cada filme estar só num deles: Brevemente → Nos Cinemas (estreou primeiro nas salas) → Acabados de Chegar (saiu em digital ou disco). As datas aparecem por baixo do título e na descrição, com o país. Nas Séries, as séries novas que estreiam nos próximos 6 meses (não as temporadas novas de séries que já existem), com a data de estreia por baixo do título. Com faixa etária, as séries filtram-se pelo género, porque antes da estreia ainda não têm classificação.
- **Categorias pela nota:** nos Filmes e nas Séries, ao escolher uma categoria (Ação, Comédia…) em qualquer catálogo, os títulos vêm do mais bem avaliado para o pior, e a lista vem toda: primeiro os que têm pelo menos 200 votos (filmes) ou 100 (séries), em que a nota é fiável, e depois os restantes, também pela nota. Na Especial da Época, a categoria usa a nota IMDb. Brevemente fica pela popularidade (os filmes ainda não têm notas).
- **Listas completas e sem páginas curtas:** as listas não têm mínimo de votos (os títulos com poucos votos ficam no fim). Só ficam de fora os títulos sem capa ou sem ID IMDb (sem eles não há streams). Uma página com poucos títulos junta a seguinte, para a app não parar a meio. O TMDB dá no máximo 10 000 títulos por lista.
- **Nomes legíveis:** títulos sem tradução que vêm do TMDB noutra escrita (tâmil, chinês, árabe…) aparecem com o nome em inglês, nos catálogos e nas fichas.
- **Documentários** (`lib/docs-catalogs.js`): separador próprio no Descobrir com Filmes Documentários e Séries Documentais, do mais bem avaliado para o pior (a lista toda: primeiro os que têm pelo menos 50 votos nos filmes ou 20 nas séries, depois os restantes), com temas (1.ª e 2.ª Guerra Mundial, Vietname, Espaço, Natureza, Crime Real…). O primeiro é "Todos os géneros". Com este separador ligado, os documentários saem dos Filmes e das Séries (e a categoria "Documentário" sai do filtro). O tema "Serviços de Emergência" (polícia, bombeiros, emergência médica, hospitais e salvamento; antes "Polícia e Patrulhas", nome que ainda funciona) usa nos filmes as palavras-chave do TMDB e nas séries a lista `data/emergency-series.json` (COPS, todas as Live PD, Border Security, 24 Hours in A&E, Paramedics, Bondi Rescue, Feuer & Flamme…), feita todos os dias por `npm run update:emergency` (`tools/update-emergency.js`): junta as séries com palavras-chave destes serviços, as de crime + reality com nome de polícia, uma pesquisa pelos nomes (muitas, como o Live PD, não têm palavras-chave no TMDB) e algumas escolhidas à mão, sem programas de tribunal nem crimes reais. Estas séries também saem do separador Séries.
- **Sagas noutras línguas:** o módulo das Sagas só tem português e inglês; em espanhol, francês, italiano e alemão o Mix traduz os separadores e as vistas (Todos, Filmes, Séries…).
- **Limite do Cloudflare grátis** (50 pedidos externos por pedido): cada pedido usa no máximo 45 pedidos ao TMDB (a escolha do dia usa só as 2 primeiras páginas, no máximo 44). As páginas ficam em cache, por isso a app vai carregando as seguintes sem passar o limite. No servidor Node não há este limite.
- **Recarga automática dos dados** (`lib/live-data.js`, só no servidor Node): quando a atualização diária grava listas novas, o servidor passa a usá-las sem reiniciar. No Cloudflare os dados vão dentro do addon e cada atualização volta a publicá-lo.
- Toda a configuração vai num só segmento do link (JSON em base64). **Se tiver a chave, não partilhes o link publicamente.**

### Atualizar as Sagas e o Wrestling

`modules/sagas` e `modules/wrestling` são cópias das pastas `Addon Stremio Sagas e Colecoes` e `Addon-Stremio-Wrestling-UFC-GitHub`. Quando mudares alguma coisa nesses addons, corre `npm run sync` aqui e reinicia o servidor. Os addons originais continuam a funcionar sozinhos.

### Publicar

**Cloudflare Workers (recomendado, grátis).** Está testado com o `wrangler dev`, que usa o mesmo motor do Cloudflare. Funcionam o manifest, os catálogos de todas as secções, as fichas do Desporto de Luta, o calendário e a página de configuração.

- O worker ocupa cerca de 670 KB comprimido, dentro do limite do plano grátis (3 MB).
- Depois do primeiro pedido, cada pedido gasta menos de 1 ms de processador. O limite do plano grátis é 10 ms.

Passos:

1. Corre `npm install`, uma vez.
2. Corre `npx wrangler login`. Abre o browser para entrares na tua conta Cloudflare.
3. Corre `npm run cf:deploy` para publicar. O endereço fica `https://addon-stremio-mix-de-catalogos.<a-tua-conta>.workers.dev` (o nome muda-se em `wrangler.toml`).
4. Cada pessoa usa a sua própria chave do TMDB, que vai no link do addon. O servidor não precisa de chave.

Para testar localmente no motor do Cloudflare, corre `npm run cf:dev` (abre em `http://127.0.0.1:8787`). A entrada do Workers é `worker.mjs`.

**Outras opções:** um host com Node ou Docker (`Dockerfile`, por exemplo no Fly.io), ou a Vercel (`vercel.json`).

O workflow do GitHub (`.github/workflows/update-catalogs.yml`) refaz as listas todos os dias. Ao gravar as listas novas no GitHub, a ligação da Cloudflare ao repositório (Workers Builds) publica o addon sozinha: é o único caminho de deploy.

---

# Especial da Época (secção)

Catálogos sazonais: Natal, Halloween, Páscoa, Dia dos Namorados, Carnaval… A época muda sozinha conforme a data e o país escolhido.

## O que aparece

- **Início:** a linha **"Especial da Época"** (filmes e séries) com os títulos da época ativa.
- **Descobrir → Especial da Época:** a mesma lista, com filtro por género. Sem filtro, mostra todos os títulos.
- **Descobrir → Épocas Sazonais:** qualquer época, em qualquer altura do ano (o filtro escolhe a época).
- Sem nenhuma época ativa, a linha mostra **Em Destaque** (os mais populares do momento).

## Configuração

Em `/configure`:

| Opção | Valores |
|---|---|
| País | 🌍 Mundo, 🇵🇹 Portugal, 🇧🇷 Brasil, 🇪🇸 Espanha, 🇫🇷 França, 🇮🇹 Itália, 🇩🇪 Alemanha, 🇬🇧 Reino Unido, 🇺🇸 EUA, 🇲🇽 México |
| Língua | Português, English, Español, Français, Italiano, Deutsch (por defeito, a do país) |
| Modo Família | Só animação e família, sem terror (com chave do TMDB, usa a classificação etária do país) |
| Ordem | ⭐ Recomendada, 🔥 Popular agora, ⭐ Melhor avaliados, 🆕 Mais recentes, 🎞️ Clássicos primeiro |
| Épocas | Desmarca as que não queres |

A configuração vai no endereço: `/pais=pt|lingua=pt|familia=1|ordem=rec|sem=namorados/manifest.json`.

## Testar no Nuvio (no PC e no telemóvel ou TV)

1. No PC: `npm start`. O terminal mostra os endereços, por exemplo `http://192.168.1.50:7020/configure`.
2. No telemóvel ou TV, **na mesma rede Wi-Fi**, abre esse endereço no browser, escolhe as opções e carrega em **Copiar link (Nuvio)**.
3. No Nuvio: **Definições → Addons → Instalar addon**, cola o link e instala.
4. Se o telemóvel não conseguir abrir o endereço, a Firewall do Windows está a bloquear a porta 7020. Aceita o aviso da firewall para o Node.js, ou abre a porta numa janela PowerShell como administrador:
   `New-NetFirewallRule -DisplayName "Mix de Catalogos" -Direction Inbound -LocalPort 7020 -Protocol TCP -Action Allow`

Para usar fora de casa, publica o addon num host com https (ver "Publicar").

## Datas das épocas

- **Fixas:** por exemplo, Natal de 15 nov a 25 dez, ou Halloween de 1 out a 2 nov.
- **Móveis, calculadas todos os anos:** Páscoa e Carnaval (a partir do cálculo da Páscoa), Dia da Mãe e Dia do Pai de cada país, Thanksgiving, Advento, Oktoberfest e Sexta-feira 13.
- Cada país tem as suas épocas e datas (`data/countries.js`). No Brasil, por exemplo, o Dia dos Namorados é a 12 de junho e o verão é em janeiro.
- A época muda à meia-noite do país. As respostas guardam-se em cache até essa hora, no máximo.
- Quando há várias épocas ao mesmo tempo, aparece primeiro a de maior prioridade. Por exemplo, Thanksgiving fica à frente do Natal e Sexta-feira 13 fica à frente de tudo.
- Se a época ativa tiver menos de 10 filmes (ou séries), essa linha passa para a **época vizinha mais próxima** que os tenha: a que acabou há menos tempo ou a que começa mais cedo. Isto acontece em separado para filmes e para séries. Em "Épocas Sazonais" só aparecem as épocas com títulos desse tipo.

## Listas de títulos

`npm run update` refaz `data/pools.json`:

- **Listas escritas à mão** em `data/seasons.js` (`"Título|ano"`, `"S:"` para séries, ou um ID `tt…`). Aparecem primeiro, pela ordem escrita. O ID IMDb de cada título encontra-se no Cinemeta e fica guardado em `data/resolved.json`. Se um título ficar errado, apaga a linha dele em `resolved.json` e escreve o ID `tt…` em `seasons.js`.
- **Fontes automáticas** (`data/sources.js`): o **Wikidata** (filmes de Natal, de terror, comédias românticas, Óscares e Palma de Ouro, filmes sobre a escola, o pai, a mãe, a Páscoa, cinema de cada país…) e os **géneros do Cinemeta** (os filmes e séries mais populares de Terror, Romance, Família, Animação…). Até 400 filmes e 400 séries automáticos por época, com nota IMDb de pelo menos 5,5.
- **Cinemeta:** géneros, nota, ano e popularidade de cada título.
- **TMDB:** com a variável `TMDB_API_KEY` (no GitHub, o segredo `TMDB_API_KEY`), junta os títulos traduzidos (pt-PT, pt-BR, es, fr, it, de…), as classificações etárias de cada país e os posters do TMDB. Também gera `data/sagas-tmdb.json` com os nomes e posters do TMDB dos títulos das Sagas. Sem a variável, as listas ficam sem estes dados.

O workflow `.github/workflows/update-catalogs.yml` corre isto todos os dias, se o projeto estiver no GitHub.

## Comandos

- `npm start` liga o servidor na porta 7020.
- `npm run update` atualiza as listas.
- `npm test` corre os testes das datas e de todos os endpoints.

## Publicar

Não tem dependências. Funciona em:

- Node, em qualquer host: `server.js`
- Vercel: `vercel.json` e `api/index.js`
- Cloudflare Workers: `wrangler.toml` e `worker.mjs`
