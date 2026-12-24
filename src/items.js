// Everything that can be earned, and what the five worlds look and sound like.
// Items come from coins (price) or from collecting stars (stars). They only change looks.
export const ITEMS = {
  ball: [
    { id: 'plain', name: 'Plain' }, { id: 'stripe', name: 'Stripe', stars: 4 }, { id: 'dots', name: 'Dots', price: 60 },
    { id: 'beach', name: 'Beach ball', price: 120 }, { id: 'swirl', name: 'Swirl', stars: 24 }, { id: 'melon', name: 'Melon', price: 200 },
    { id: 'checker', name: 'Checker', price: 260 }, { id: 'stars', name: 'Starry', stars: 60 }, { id: 'planet', name: 'Planet', price: 400 }, { id: 'eye', name: 'Eyeball', stars: 110 },
  ],
  block: [
    { id: 'coral', name: 'Coral', colors: ['#e8694a', '#ffd9b8'] }, { id: 'teal', name: 'Teal', colors: ['#1f8f8a', '#c4ece4'], stars: 10 },
    { id: 'candy', name: 'Candy', colors: ['#e65a8f', '#ffe1ec'], price: 80 }, { id: 'cobalt', name: 'Cobalt', colors: ['#3a5fd0', '#d5defa'], price: 140 },
    { id: 'lime', name: 'Lime', colors: ['#7fae2b', '#eef7cf'], stars: 38 }, { id: 'ink', name: 'Ink', colors: ['#2c2f3a', '#e8e2d4'], price: 240 },
    { id: 'gold', name: 'Gold', colors: ['#d79a1c', '#fff0c2'], stars: 85 }, { id: 'royal', name: 'Royal', colors: ['#6b3fb0', '#ffe08a'], price: 420 },
  ],
  trail: [
    { id: 'none', name: 'No trail' }, { id: 'dust', name: 'Dust', stars: 7 }, { id: 'ribbon', name: 'Ribbon', price: 100 }, { id: 'bubbles', name: 'Bubbles', stars: 48 },
    { id: 'confetti', name: 'Confetti', price: 300 }, { id: 'comet', name: 'Comet', stars: 140 },
  ],
};
export const KINDS = { ball: 'Balls', block: 'Blocks', trail: 'Trails' };
export const find = (kind, id) => ITEMS[kind].find(i => i.id === id);
export const starItems = Object.entries(ITEMS).flatMap(([kind, l]) => l.filter(i => i.stars).map(i => ({ kind, ...i }))).sort((a, b) => a.stars - b.stars);

export const WORLDS = [
  { name: 'Meadow', bg: '#cfe3dc', tiles: ['#a9cdbd', '#6f9f92'], wall: '#64897d', base: '#4d6f66', ink: '#1d3a34', soft: '#46635c', line: '#8fb0a6', water: '#2f7fb8' },
  { name: 'Harbour', bg: '#cfe0ee', tiles: ['#a9c8e0', '#6f97b8'], wall: '#54799a', base: '#41607b', ink: '#17324a', soft: '#3f5d77', line: '#8dadc8', water: '#164f8c' },
  { name: 'Dunes', bg: '#f1e6cd', tiles: ['#e4d3a8', '#bba470'], wall: '#a18a58', base: '#7c6a42', ink: '#3d2f12', soft: '#6b5a33', line: '#c5b283', water: '#2f86b0' },
  { name: 'Blossom', bg: '#f3dfe3', tiles: ['#e5c0c8', '#b98792'], wall: '#9c6976', base: '#784e59', ink: '#451f2b', soft: '#76505b', line: '#cfa2ad', water: '#3a80b8' },
  { name: 'Slate', bg: '#dde3ea', tiles: ['#bfcad5', '#8494a5'], wall: '#687889', base: '#4e5c6b', ink: '#1f2a37', soft: '#4c5b6b', line: '#a0aebd', water: '#2673ad' },
];
