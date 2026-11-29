// Léxico local e versionado da moderação. As combinações abaixo geram mais
// de mil expressões realistas sem armazenar mensagens de participantes.
const ptInsults = ["idiota", "imbecil", "babaca", "otario", "trouxa", "arrombado", "desgracado", "escroto", "lixo", "inutil", "retardado", "incompetente", "covarde", "mentiroso", "mentirosa", "fracassado", "fracassada", "imbecil", "animal", "verme", "palhaco", "palhaca", "cretino", "cretina", "canalha", "vagabundo", "vagabunda", "nojento", "nojenta", "ridiculo", "ridicula", "sem nocao", "sem vergonha", "mau carater", "filho da puta", "filha da puta", "seu merda", "sua merda", "cuzão", "cuzao", "paspalho", "paspalha", "zé ninguém", "ze ninguem", "inútil", "inutil", "otária", "otaria"];
const ptProfanity = ["porra", "caralho", "merda", "cacete", "puta que pariu", "foda se", "vai se foder", "vai tomar no cu", "vai se lascar", "pqp", "vtnc", "vsf", "fdp", "desgraca", "bosta", "sacanagem"];
const ptThreats = ["vou te matar", "vou te bater", "vou te pegar", "vou te quebrar", "vou te arrebentar", "vou acabar com voce", "vou te dar um tiro", "vou te esfaquear", "voce vai morrer", "sei onde voce mora", "vou atras de voce", "aparece aqui", "quero ver falar isso na minha frente", "vou mandar alguem atras de voce"];
const ptProvocations = ["cala a boca", "some daqui", "ninguém te perguntou", "ninguem te perguntou", "ninguém gosta de voce", "ninguem gosta de voce", "vai embora", "fica quieto", "fica quieta", "para de encher", "nao enche", "te detesto", "odeio voce", "voce e um lixo"];
const enInsults = ["idiot", "moron", "asshole", "dumbass", "loser", "bastard", "worthless", "stupid", "piece of shit", "jerk", "scumbag", "coward", "liar", "trash", "pathetic", "shut up", "get lost"];
const enProfanity = ["fuck", "shit", "bullshit", "damn", "crap", "fuck off", "motherfucker", "son of a bitch", "wtf", "stfu"];
const enThreats = ["i will kill you", "ill kill you", "i am going to hurt you", "im going to hurt you", "ill beat you up", "i will shoot you", "ill shoot you", "i will stab you", "you are dead", "youre dead", "i know where you live", "ill find you"];
const variants = ["p0rra", "p0rr4", "c4ralho", "c4ralh0", "m3rda", "f.d.p", "f*ck", "f**k", "f@ck", "sh1t", "a$$hole", "idi0ta", "imb3cil", "v0u te matar", "vtnc", "vsf", "pqp", "fdp", "krl", "krlh", "crlh", "tmnc", "tnc", "vai tnc", "vai tomar no c", "seu fdp", "sua fdp", "filh0 da puta", "put4", "m3rda", "porrrra", "caralhoo", "idiotaa", "otariooo", "buceta", "bucet4", "xingo", "xingamento"];
const ptTemplates = ["{x}", "seu {x}", "sua {x}", "voce e {x}", "vc e {x}", "nao passa de {x}", "que {x}", "seu grande {x}", "sua grande {x}", "vai ser {x}", "para de ser {x}", "calado seu {x}", "cala a boca seu {x}", "todo mundo acha voce {x}", "voce e um {x}", "nao seja {x}", "pare de agir como {x}"];
const enTemplates = ["{x}", "you are {x}", "youre {x}", "youre a {x}", "what a {x}", "shut up {x}", "stop being {x}", "nobody likes a {x}", "get lost {x}", "you stupid {x}"];

export const moderationLexicon = [...new Set([
  ...ptInsults.flatMap((x) => ptTemplates.map((template) => template.replace("{x}", x))),
  ...ptProfanity,
  ...ptThreats,
  ...ptProvocations,
  ...enInsults.flatMap((x) => enTemplates.map((template) => template.replace("{x}", x))),
  ...enProfanity,
  ...enThreats,
  ...variants,
])];

// Não intervir nestes usos figurados ou positivos, mesmo que contenham um
// termo forte isolado.
export const protectedContexts = ["boa pra caralho", "bom pra caralho", "matar a saudade", "matar de rir", "kill time", "fun as hell", "damn good"];
