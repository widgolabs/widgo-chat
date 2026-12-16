export type Emoji = { emoji: string; name: string; category: number };

/** Category names in tab order; the packed table below has one string per category. */
export const EMOJI_CATEGORIES: readonly string[] = [
  "Smileys",
  "People",
  "Animals",
  "Food",
  "Travel",
  "Activities",
  "Objects",
  "Symbols",
];

// One entry per emoji: the emoji, a space, then short searchable words. Pipes split entries;
// a packed table keeps the data far smaller than an array of objects.
const PACKED: readonly string[] = [
  "😀 grinning|😃 big grin|😄 grinning eyes|😁 beaming|😆 laughing|😅 sweat smile|🤣 rofl|😂 joy|🙂 slight smile|🙃 upside down|😉 wink|😊 blush|😇 halo|🥰 hearts|😍 heart eyes|🤩 star struck|😘 kiss|😗 kissing|😚 kissing closed eyes|😙 kissing smile|🥲 tear smile|😋 yummy|😛 tongue|😜 wink tongue|🤪 zany|😝 squint tongue|🤑 money mouth|🤗 hug|🤭 hand over mouth|🤫 shush|🤔 thinking|🫡 salute|🤐 zipper mouth|🤨 raised eyebrow|😐 neutral|😑 expressionless|😶 no mouth|🫥 dotted face|😏 smirk|😒 unamused|🙄 eye roll|😬 grimace|😮‍💨 exhale|🤥 lying|😌 relieved|😔 pensive|😪 sleepy|🤤 drool|😴 sleeping|😷 mask",
  "👋 wave|🤚 raised back|🖐 hand|✋ raised hand|🖖 vulcan|🫱 rightward hand|👌 ok|🤌 pinched|🤏 pinch|✌ victory|🤞 crossed fingers|🫰 heart fingers|🤟 love you|🤘 rock on|🤙 call me|👈 point left|👉 point right|👆 point up|👇 point down|☝ index up|👍 thumbs up|👎 thumbs down|✊ fist|👊 punch|🤛 left fist|🤜 right fist|👏 clap|🙌 raised hands|🫶 heart hands|👐 open hands|🤲 palms up|🤝 handshake|🙏 pray|💪 muscle|🦵 leg|🦶 foot|👂 ear|👃 nose|👀 eyes|👅 tongue|🧠 brain|🫀 heart organ|🦷 tooth|🦴 bone|👶 baby|🧒 child|👦 boy|👧 girl|🧑 adult|🧓 older adult",
  "🐶 dog|🐱 cat|🐭 mouse|🐹 hamster|🐰 rabbit|🦊 fox|🐻 bear|🐼 panda|🐨 koala|🐯 tiger|🦁 lion|🐮 cow|🐷 pig|🐸 frog|🐵 monkey face|🙈 see no evil|🙉 hear no evil|🙊 speak no evil|🐒 monkey|🦆 duck|🐔 chicken|🐧 penguin|🐦 bird|🐤 chick|🦅 eagle|🦉 owl|🦇 bat|🐺 wolf|🐗 boar|🐴 horse|🦄 unicorn|🐝 bee|🦋 butterfly|🐌 snail|🐞 ladybug|🐜 ant|🕷 spider|🦂 scorpion|🐢 turtle|🐍 snake|🦎 lizard|🐙 octopus|🦑 squid|🦐 shrimp|🦞 lobster|🐠 tropical fish|🐟 fish|🐬 dolphin|🐳 whale|🦈 shark",
  "🍏 green apple|🍎 red apple|🍐 pear|🍊 orange|🍋 lemon|🍌 banana|🍉 watermelon|🍇 grapes|🍓 strawberry|🫐 blueberries|🍈 melon|🍒 cherries|🍑 peach|🥭 mango|🍍 pineapple|🥥 coconut|🥝 kiwi|🍅 tomato|🥑 avocado|🥦 broccoli|🥬 leafy green|🥒 cucumber|🌶 chili|🫑 pepper|🥕 carrot|🧄 garlic|🧅 onion|🥔 potato|🍠 sweet potato|🥐 croissant|🍞 bread|🥖 baguette|🥨 pretzel|🧀 cheese|🥚 egg|🍳 cooking|🥞 pancakes|🧇 waffle|🥓 bacon|🍔 burger|🍟 fries|🍕 pizza|🌭 hot dog|🥪 sandwich|🌮 taco|🌯 burrito|🍜 noodles|🍝 pasta|🍣 sushi|🍩 donut",
  "🚗 car|🚕 taxi|🚙 suv|🚌 bus|🚎 trolley|🏎 race car|🚓 police|🚑 ambulance|🚒 fire engine|🚐 van|🛻 pickup|🚚 truck|🚛 lorry|🚜 tractor|🛴 scooter|🚲 bike|🛵 moped|🏍 motorcycle|✈ plane|🛫 takeoff|🛬 landing|🚀 rocket|🛸 ufo|🚁 helicopter|⛵ sailboat|🚤 speedboat|🛳 ship|🚢 boat|⚓ anchor|🚉 station|🚆 train|🚇 metro|🚊 tram|🚝 monorail|🚞 railway|🏔 mountain|🌋 volcano|🏕 camping|🏖 beach|🏜 desert|🏝 island|🏞 park|🌅 sunrise|🌄 sunrise mountains|🌇 sunset|🌃 night|🌉 bridge|🗼 tokyo tower|🗽 statue liberty|🏰 castle",
  "⚽ soccer|🏀 basketball|🏈 football|⚾ baseball|🥎 softball|🎾 tennis|🏐 volleyball|🏉 rugby|🥏 frisbee|🎱 billiards|🏓 ping pong|🏸 badminton|🥊 boxing|🥋 karate|⛳ golf|⛸ skating|🎿 skiing|🛷 sled|🏂 snowboard|🏋 weightlifting|🤸 cartwheel|🤺 fencing|🏇 horse racing|🧘 yoga|🏄 surfing|🏊 swimming|🚴 cycling|🚵 mountain bike|🧗 climbing|🤾 handball|🏌 golfing|🎣 fishing|🥅 goal net|🎯 target|🎳 bowling|🎮 game|🕹 joystick|🎲 dice|🧩 puzzle|🎨 art|🎬 movie|🎤 microphone|🎧 headphones|🎼 music score|🎹 piano|🥁 drum|🎸 guitar|🎺 trumpet|🎻 violin|🏆 trophy",
  "⌚ watch|📱 phone|💻 laptop|⌨ keyboard|🖥 desktop|🖨 printer|🖱 mouse|💽 disk|💾 floppy|💿 cd|📀 dvd|📷 camera|📸 flash camera|📹 video camera|🎥 movie camera|📞 telephone|☎ phone receiver|📟 pager|📠 fax|📺 tv|📻 radio|⏰ alarm|⏱ stopwatch|⏲ timer|🕰 clock|💡 bulb|🔦 flashlight|🕯 candle|🔋 battery|🪫 low battery|🔌 plug|💰 money bag|💳 card|💎 gem|⚖ scales|🔧 wrench|🔨 hammer|🛠 tools|⚙ gear|🧰 toolbox|🧲 magnet|🔬 microscope|🔭 telescope|💉 syringe|💊 pill|🩹 bandage|🚪 door|🛏 bed|🪑 chair|🧳 luggage",
  "❤️ red heart|🧡 orange heart|💛 yellow heart|💚 green heart|💙 blue heart|💜 purple heart|🖤 black heart|🤍 white heart|🤎 brown heart|💔 broken heart|❣ heart exclamation|💕 two hearts|💞 revolving hearts|💓 beating heart|💗 growing heart|💖 sparkling heart|💘 arrow heart|💝 ribbon heart|☮ peace|✝ cross|☪ star crescent|🕉 om|☸ wheel dharma|✡ star david|🔯 star dots|☯ yin yang|⛎ ophiuchus|♈ aries|♉ taurus|♊ gemini|♋ cancer|♌ leo|♍ virgo|♎ libra|♏ scorpio|♐ sagittarius|♑ capricorn|♒ aquarius|♓ pisces|🆔 id|⚛ atom|🉑 accept|☢ radioactive|☣ biohazard|📴 phone off|📳 vibrate|🈶 not free|💯 hundred|🔴 red circle|🟢 green circle",
];

const parse = (packed: string, category: number): Emoji[] =>
  packed.split("|").map((entry) => {
    const at = entry.indexOf(" ");
    return { emoji: entry.slice(0, at), name: entry.slice(at + 1), category };
  });

/** Every built-in emoji, in tab order. */
export const EMOJI: readonly Emoji[] = PACKED.flatMap(parse);

/** Matches names, and an emoji typed into the field. An empty query keeps everything. */
export function searchEmoji(query: string): Emoji[] {
  const q = query.trim().toLowerCase();
  if (q === "") return [...EMOJI];
  return EMOJI.filter((e) => e.name.includes(q) || e.emoji === q);
}

/** Newest first, no duplicates, capped: the in-memory recents row. */
export function pushRecent(list: readonly string[], emoji: string, max = 16): string[] {
  return [emoji, ...list.filter((e) => e !== emoji)].slice(0, max);
}
