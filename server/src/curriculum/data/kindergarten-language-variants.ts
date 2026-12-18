type KindergartenLanguageVariant = { question: string; answer: string; choices: string[]; explanation: string; spoken?: string };

/** Additional original prompts for Kindergarten language and foundational-reading practice. */
export const kindergartenLanguageVariants: Record<string, KindergartenLanguageVariant[]> = {
  "K.L.1.b": [{ question: "Which word names a person?", answer: "teacher", choices: ["teacher", "run", "yellow"], explanation: "Teacher names a person." }],
  "K.L.1.c": [{ question: "Which word means more than one dog?", answer: "dogs", choices: ["dogs", "dog", "dogged"], explanation: "Dogs means more than one dog." }],
  "K.L.1.d": [{ question: "The cat is ___ the chair. Which word tells where?", answer: "beside", choices: ["beside", "green", "jump"], explanation: "Beside tells where the cat is." }],
  "K.L.1.e": [{ question: "Which question word asks about a person?", answer: "Who", choices: ["Who", "Where", "When"], explanation: "Who asks about a person." }],
  "K.L.2.a": [{ question: "Which sentence starts the right way?", answer: "I see a frog.", choices: ["I see a frog.", "i look at a frog.", "we play outside."], explanation: "A sentence starts with a capital letter." }],
  "K.L.2.b": [{ question: "Which mark belongs at the end? Can you hop___", answer: "?", choices: ["?", ".", ","], explanation: "A question ends with a question mark." }],
  "K.L.2.c": [{ question: "Which letters spell the word you hear: map?", answer: "map", choices: ["map", "mop", "pam"], explanation: "The sounds m, a, p spell map." }],
  "K.L.2.d": [{ question: "Which word is spelled the right way?", answer: "sun", choices: ["sun", "sunn", "san"], explanation: "Sun uses the letters s, u, and n in that order." }],
  "K.L.4.a": [{ question: "The towel is dry, not wet. What does dry mean?", answer: "not wet", choices: ["not wet", "very loud", "full of snow"], explanation: "The sentence tells that dry means not wet." }],
  "K.L.4.b": [{ question: "In the word redo, what does re mean?", answer: "again", choices: ["again", "not", "very"], explanation: "Re at the start of a word can mean again, so redo means do again." }],
  "K.L.5.a": [{ question: "Which two things are both vehicles?", answer: "bus and car", choices: ["bus and car", "bus and apple", "car and sock"], explanation: "A bus and car are both vehicles." }],
  "K.L.5.b": [{ question: "Which word tells about a flower?", answer: "yellow", choices: ["yellow", "because", "under"], explanation: "Yellow tells what a flower can look like." }],
  "K.L.5.c": [{ question: "What is the opposite of fast?", answer: "slow", choices: ["slow", "tall", "blue"], explanation: "Slow means the opposite of fast." }],
  "K.L.5.d": [{ question: "Which item would you use to eat soup?", answer: "a spoon", choices: ["a spoon", "a shoe", "a crayon"], explanation: "A spoon is used to eat soup." }],
  "K.L.6": [{ question: "Which word names a color?", answer: "orange", choices: ["orange", "skip", "above"], explanation: "Orange can name a color." }],
  "K.RF.1.a": [{ question: "Which part of a book shows its name?", answer: "the cover", choices: ["the cover", "the table", "the shoe"], explanation: "A book's cover shows its title or name." }],
  "K.RF.1.b": [{ question: "When you read, which way do your eyes move across the words?", answer: "from left to right", choices: ["from left to right", "from right to left", "from bottom to top"], explanation: "English print moves from left to right." }],
  "K.RF.1.c": [{ question: "Which words make a whole sentence that makes sense?", answer: "The bird can fly.", choices: ["The bird can fly.", "bird the fly", "can bird the"], explanation: "The sentence makes a complete thought." }],
  "K.RF.2.b": [{ question: "Which word starts with the same sound as moon?", answer: "map", choices: ["map", "sun", "top"], explanation: "Moon and map both begin with the m sound." }],
  "K.RF.2.c": [{ question: "Put these sounds together: s, u, n. What word do they make?", spoken: "Put these sounds together: sss, uuu, nnn. What word do they make?", answer: "sun", choices: ["sun", "sin", "sat"], explanation: "The sounds s, u, n go together to make sun." }],
  "K.RF.2.e": [{ question: "Say pig. Now change the p sound at the start to a d sound. What word do you get?", spoken: "Say pig. Now change the puh sound at the start to a duh sound. What word do you get?", answer: "dig", choices: ["dig", "dog", "pig"], explanation: "Pig with a d sound at the start is dig." }],
  "K.RF.3.a": [{ question: "Which word starts with the sound that the letter s makes?", spoken: "Which word starts with the sound that the letter S makes?", answer: "seal", choices: ["seal", "map", "dog"], explanation: "The letter s makes the sss sound, like at the start of seal." }],
  "K.RF.3.b": [{ question: "Which word has the same middle sound as sit?", answer: "pig", choices: ["pig", "peg", "pug"], explanation: "Pig and sit both have the i sound in the middle." }],
  "K.RF.3.c": [{ question: "Find the word “is”.", spoken: "Find the word: is.", answer: "is", choices: ["is", "it", "his"], explanation: "Is is a word we see all the time, so it helps to know it right away." }],
  "K.RF.3.d": [{ question: "Sit and sat look almost the same. Which letter is different?", answer: "the middle letter", choices: ["the middle letter", "the first letter", "the last letter"], explanation: "Sit has i in the middle, and sat has a in the middle." }]
};
