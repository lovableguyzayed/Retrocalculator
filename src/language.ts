import type { Unit } from "./calc";

export type Language = 'hi' | 'en';

const en = {
  units: { g: 'g', kg: 'kg', quintal: 'quintal', ton: 'ton', ml: 'ml', l: 'litre' } as Record<Unit, string>,

  // What the robot says
  typeFirstRate: 'Hello! Type the rate, like 42',
  chooseOrType: 'Tap an item, or type a new rate',
  quantityZero: 'Quantity cannot be 0',
  pressNext: 'Now press NEXT',
  typeMoney: 'Type the money, like 100',
  typeQuantity: 'Type the quantity, like 2.5',
  youGet: (money: string, goods: string) => `${money} gives ${goods}`,
  itCosts: (goods: string, money: string) => `${goods}: ${money}`,
  rateSaved: (name: string) => `Saved: ${name}`,
  pressBackAgain: 'Press back again to close',

  // On the screen
  rate: 'Rate',
  save: 'SAVE',
  update: 'UPDATE',
  saved: 'SAVED',
  lastRate: 'Last rate',
  noSavedItems: 'Your saved items will show here',
  clear: 'CLEAR',
  next: 'NEXT',
  offline: 'OFFLINE',

  // Panels that open over the screen
  rateUnitTitle: 'Rate is for',
  amountUnitTitle: 'Quantity in',
  savedItems: 'Saved items',
  saveTitle: (rate: string) => `Save ${rate}`,
  appName: 'Bhav Calculator',
  openCalculator: 'Open the calculator',
  about: 'About Bhav Calculator',
  aboutText: 'Works out how much you get for your money, and what a quantity costs. It works without the internet.',
  privacyTitle: 'Privacy Policy',
  privacyText: [
    'This app does not ask for your name, number, location or any other information, and sends nothing to anyone.',
    'The microphone is on only while the robot repeats your words, after you press Speak. Your voice is not saved or sent.',
    'The rates you save stay on this phone. If Google backup is on for your phone, a copy may be kept in your own Google account.',
    'To remove everything, delete your saved items or uninstall the app.'
  ],

  autoSpeak: 'Robot says the answer by itself',

  // The robot full size
  roomTitle: 'Robot Fun',
  roomAbout: 'It dances, bends, and repeats what you say',
  roomHint: 'Pull my hands, feet or head to bend me',
  roomDance: 'Dance',
  roomStraighten: 'Straighten',
  roomSpeak: 'Speak',
  roomStop: 'Stop',
  roomDancing: 'Watch me dance!',
  roomTalk: {
    asking: 'Please allow the microphone',
    listening: 'Say something. I will repeat it!',
    hearing: 'I am listening…',
    speaking: 'I am a robot!'
  },
  roomSoundOff: 'The sound is off. Turn it on with the button above.',
  roomRefused: 'I cannot hear you. Allow the microphone for this app in the phone settings.',
  roomNoMicrophone: 'The microphone did not start. Please try again.',

  // The robot's game
  gameTitle: 'Catch the Goods',
  gameAbout: 'Catch what falls, avoid the bombs',
  gameMove: 'Slide your finger to move the robot',
  gameGoods: 'Catch the goods: +1',
  gameCoin: 'Catch a coin: +5',
  gameBomb: 'Stay away from bombs',
  gameHearts: 'Miss goods or touch a bomb and you lose a heart. You have 3.',
  start: 'START',
  gamePaused: 'Game paused',
  resume: 'CONTINUE',
  gameOver: 'Game over',
  bestScore: (score: number) => `Best score: ${score}`,
  newBest: 'New best score!',
  playAgain: 'PLAY AGAIN',
  backToCalculator: 'Back to the calculator',
  heartsLeft: (hearts: number) => `Hearts left: ${hearts}`,

  itemName: 'Item name',
  exampleWeight: 'Rice',
  exampleVolume: 'Milk',
  deleteQuestion: (name: string) => `Delete ${name}?`,
  delete: 'DELETE',
  keep: 'KEEP',

  // Problems
  problem: 'Something went wrong',
  ok: 'OK',
  cannotOpenRates: 'Could not open your saved rates. Please close the app and open it again.',
  cannotSaveRate: 'This rate could not be saved on the phone. You can still calculate with it now.',
  cannotDeleteRate: 'This rate could not be deleted. Please try again.',
  cannotSpeak: 'The robot could not speak. The answer on the screen is still right.',

  // Read aloud by the phone's screen reader for buttons without words
  ratePrice: 'Rate price',
  rateQuantity: 'Rate quantity',
  rateUnit: 'Rate unit',
  amount: 'Amount',
  amountUnit: 'Amount unit',
  moneyToGoods: 'How much will I get for this money',
  goodsToMoney: 'How much will this quantity cost',
  newRate: 'New rate',
  deleteItem: (name: string) => `Delete ${name}`,
  deleteDigit: 'Delete last digit',
  close: 'Close',
  hearAnswer: 'Hear the answer',
  stopSpeaking: 'Stop speaking',
  soundOff: 'Turn sound off',
  soundOn: 'Turn sound on',

  // The other language, written in that language
  otherLanguage: 'हिंदी',
  otherLanguageName: 'हिंदी में बदलें'
};

export type Words = typeof en;

// No full stop (।) in what the robot says: after a number it reads like a 1.
const hi: Words = {
  units: { g: 'ग्राम', kg: 'किलो', quintal: 'क्विंटल', ton: 'टन', ml: 'एमएल', l: 'लीटर' },

  typeFirstRate: 'नमस्ते! भाव लिखें, जैसे 42',
  chooseOrType: 'सामान चुनें, या नया भाव लिखें',
  quantityZero: 'मात्रा 0 नहीं हो सकती',
  pressNext: 'अब “आगे” दबाएँ',
  typeMoney: 'कितने रुपये का? जैसे 100',
  typeQuantity: 'कितना चाहिए? जैसे 2.5',
  youGet: (money, goods) => `${money} में ${goods}`,
  itCosts: (goods, money) => `${goods} के ${money}`,
  rateSaved: (name) => `सेव हो गया: ${name}`,
  pressBackAgain: 'बंद करने के लिए फिर से दबाएँ',

  rate: 'भाव',
  save: 'सेव करें',
  update: 'अपडेट करें',
  saved: 'सेव है',
  lastRate: 'पिछला भाव',
  noSavedItems: 'सेव किया सामान यहाँ दिखेगा',
  clear: 'साफ़',
  next: 'आगे',
  offline: 'ऑफ़लाइन',

  rateUnitTitle: 'भाव किसमें है?',
  amountUnitTitle: 'मात्रा किसमें है?',
  savedItems: 'सेव किया सामान',
  saveTitle: (rate) => `${rate} सेव करें`,
  appName: 'भाव कैलकुलेटर',
  openCalculator: 'कैलकुलेटर खोलें',
  about: 'भाव कैलकुलेटर के बारे में',
  aboutText: 'यह बताता है कि इतने रुपये में कितना माल मिलेगा, और इतने माल का दाम कितना होगा। यह बिना इंटरनेट के चलता है।',
  privacyTitle: 'प्राइवेसी पॉलिसी',
  privacyText: [
    'यह ऐप आपका नाम, नंबर, जगह या कोई और जानकारी नहीं माँगता, और किसी को कुछ नहीं भेजता।',
    'माइक तभी चलता है जब आप “बोलें” दबाते हैं, ताकि रोबोट आपकी बात दोहरा सके। आपकी आवाज़ न सेव होती है, न कहीं भेजी जाती है।',
    'आपके सेव किए हुए भाव इसी फ़ोन में रहते हैं। अगर फ़ोन का गूगल बैकअप चालू है, तो उनकी एक कॉपी आपके अपने गूगल खाते में रह सकती है।',
    'सब कुछ मिटाने के लिए सेव किया सामान हटाएँ, या ऐप अनइंस्टॉल करें।'
  ],

  autoSpeak: 'रोबोट जवाब खुद बोलकर सुनाए',

  roomTitle: 'रोबोट की मस्ती',
  roomAbout: 'नाचे, मुड़े, आपकी बात दोहराए',
  roomHint: 'मेरे हाथ, पैर या सिर पकड़कर मोड़ें',
  roomDance: 'नाच',
  roomStraighten: 'सीधा करें',
  roomSpeak: 'बोलें',
  roomStop: 'रोकें',
  roomDancing: 'देखिए मेरा नाच!',
  roomTalk: {
    asking: 'माइक की इजाज़त दें',
    listening: 'कुछ बोलिए, मैं वही दोहराऊँगा!',
    hearing: 'सुन रहा हूँ…',
    speaking: 'मैं रोबोट हूँ!'
  },
  roomSoundOff: 'आवाज़ बंद है। ऊपर वाले बटन से चालू करें।',
  roomRefused: 'मुझे सुनाई नहीं दे रहा। फ़ोन की सेटिंग में इस ऐप को माइक की इजाज़त दें।',
  roomNoMicrophone: 'माइक चालू नहीं हुआ। दोबारा कोशिश करें।',

  gameTitle: 'माल पकड़ो',
  gameAbout: 'गिरता माल पकड़ें, बम से बचें',
  gameMove: 'उँगली सरकाकर रोबोट को चलाएँ',
  gameGoods: 'माल पकड़ें: +1',
  gameCoin: 'सिक्का पकड़ें: +5',
  gameBomb: 'बम से बचें',
  gameHearts: 'माल छूटा या बम लगा, तो एक दिल कम। कुल 3 दिल हैं।',
  start: 'शुरू करें',
  gamePaused: 'खेल रुका है',
  resume: 'आगे खेलें',
  gameOver: 'खेल खत्म',
  bestScore: (score) => `सबसे ज़्यादा स्कोर: ${score}`,
  newBest: 'नया रिकॉर्ड!',
  playAgain: 'फिर से खेलें',
  backToCalculator: 'हिसाब पर लौटें',
  heartsLeft: (hearts) => `${hearts} दिल बचे`,

  itemName: 'सामान का नाम',
  exampleWeight: 'चावल',
  exampleVolume: 'दूध',
  deleteQuestion: (name) => `${name} हटाएँ?`,
  delete: 'हटाएँ',
  keep: 'रहने दें',

  problem: 'कुछ गड़बड़ हुई',
  ok: 'ठीक है',
  cannotOpenRates: 'सेव किए हुए भाव नहीं खुल पाए। ऐप बंद करके दोबारा खोलें।',
  cannotSaveRate: 'यह भाव फ़ोन में सेव नहीं हो पाया। अभी का हिसाब फिर भी कर सकते हैं।',
  cannotDeleteRate: 'यह भाव नहीं हट पाया। दोबारा कोशिश करें।',
  cannotSpeak: 'रोबोट बोल नहीं पाया। स्क्रीन पर दिख रहा जवाब सही है।',

  ratePrice: 'भाव के रुपये',
  rateQuantity: 'भाव की मात्रा',
  rateUnit: 'भाव की इकाई',
  amount: 'कितना',
  amountUnit: 'मात्रा की इकाई',
  moneyToGoods: 'इतने रुपये में कितना मिलेगा',
  goodsToMoney: 'इतनी मात्रा का दाम कितना होगा',
  newRate: 'नया भाव',
  deleteItem: (name) => `${name} हटाएँ`,
  deleteDigit: 'आखिरी अंक मिटाएँ',
  close: 'बंद करें',
  hearAnswer: 'जवाब सुनें',
  stopSpeaking: 'बोलना रोकें',
  soundOff: 'आवाज़ बंद करें',
  soundOn: 'आवाज़ चालू करें',

  otherLanguage: 'EN',
  otherLanguageName: 'Change to English'
};

export const WORDS: Record<Language, Words> = { hi, en };
