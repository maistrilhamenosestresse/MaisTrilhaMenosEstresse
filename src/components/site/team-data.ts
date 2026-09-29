export const teamMembers = [
  {
    slug: "nivia-maria",
    name: "Nívea Maria",
    role: "Guia e Fundadora",
    image: "/assets/FOTO-DA-EQUIPE/NIVEA.jpeg",
    imagePosition: "center 42%",
    intro: "O ecoturismo transformou a minha vida e se tornou o meu grande propósito.",
    biography: [
      "Me chamo Nívea Maria, tenho 35 anos e, há três, o ecoturismo transformou a minha vida. Minha conexão com a natureza vem de berço: sempre amei o simples, o essencial, e é nela que me sinto verdadeiramente em casa.",
      "Cresci vendo meu tio desbravar trilhas e escalar montanhas. Eu ajudava a arrumar a mochila dele fascinada por aquele universo, mas, por muito tempo, sufoquei esse sonho. Acreditava que aquela vida não era para mim — que não era o lugar de uma mulher, mãe e casada, aos 32 anos.",
      "Tudo mudou quando organizei uma viagem para a Cachoeira do Tabuleiro, na tentativa de animar esse meu tio que passava por um momento difícil. Ele acabou não podendo ir, e eu decidi encarar o desafio sozinha. Mas a vida tem formas lindas de nos surpreender: o que seria uma viagem solitária virou uma expedição inesquecível de cinco mulheres. Amigas e até a minha mãe embarcaram comigo de madrugada, rumo ao desconhecido.",
      "Nesse dia aconteceu de tudo: enfrentamos um frio de 7 graus, o carro ferveu na estrada e até o dono de uma carteira perdida nós tivemos que procurar. Mas sabe de uma coisa? Nada disso ofuscou a magia daquele momento. Pelo contrário: foi ali, superando cada obstáculo, que eu resgatei uma força e uma coragem que nem sabia que existiam em mim.",
      "Hoje, fiz dessa descoberta o meu grande propósito de vida. Guiar pessoas e levá-las a lugares que elas achavam ser impossíveis de alcançar é o que faz o meu coração bater mais forte. Ver de perto o brilho nos olhos e a emoção de cada um ao se conectar com a natureza é um privilégio indescritível. Eu não apenas amo o que eu faço: eu vivo o meu maior sonho.",
    ],
  },
  {
    slug: "wellington-ferreira",
    name: "Wellington Ferreira",
    role: "Guia",
    image: "/assets/FOTO-DA-EQUIPE/WELLINGTON.jpeg",
    imagePosition: "center 48%",
    intro: "Entrei como cliente e encontrei uma verdadeira família.",
    biography: [
      "Minha história no Mais Trilha Menos Estresse começou de um jeito bem inusitado: caí de gaiato por indicação de uma amiga. Aquele foi o meu primeiro trekking em grupo e, para ser sincero, eu não esperava a proporção que isso tomaria na minha vida.",
      "Por ser bastante tímido, no começo eu ficava bem na minha, caladinho. Mas o que eu encontrei aqui não foi apenas um grupo de trilhas, foi uma verdadeira família. A forma como fui acolhido e abraçado me permitiu conquistar o meu espaço e, a cada dia, fui me envolvendo mais.",
      "Como a minha jornada começou do outro lado, sendo cliente, eu sei exatamente qual é a sensação de ser recebido por essa equipe. Hoje, não me vejo fazendo outra coisa e amo profundamente o meu trabalho. Acredito que não exista outro grupo igual ao nosso: a nossa ideia é proporcionar algo que todos possam fazer. Não entregamos apenas passeios, mas sim a experiência de uma família se divertindo no meio das cachoeiras e das pedras. Sou muito feliz por fazer parte dessa equipe e mal posso esperar para guiar você na sua próxima aventura!",
    ],
  },
  {
    slug: "palestino",
    name: "Palestino",
    role: "Motorista Oficial",
    image: "/assets/FOTO-DA-EQUIPE/PALESTINO.jpeg",
    imagePosition: "center 48%",
    intro: "O que começou como um frete transformou-se em amizade, parceria e família.",
    biography: [
      "Conheci o Mais Trilha através do meu antigo trabalho, quando fui escalado para um frete com o grupo. Fui tão bem acolhido por todos que, nas viagens seguintes, me tornei o motorista oficial. O que começou como uma simples prestação de serviço transformou-se em amizade, parceria e família.",
      "Essa jornada mudou completamente a minha vida. Eu vinha de uma rotina exaustiva nas estradas, e o ecoturismo me conectou profundamente com a natureza, onde o estresse e as preocupações ficaram para trás. O grupo se tornou minha rede de apoio, sempre me motivando a evoluir. Hoje, o Mais Trilha é parte de quem eu sou. Na trilha, ninguém solta a mão de ninguém e somos todos iguais.",
    ],
  },
] as const;

export type TeamMember = (typeof teamMembers)[number];
