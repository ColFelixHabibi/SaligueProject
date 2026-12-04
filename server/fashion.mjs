// Keeps Saligue fashion-only. The server itself looks at every listing photo with the same AI model the app
// uses for search (MobileCLIP), so a modified app can't skip the check, and checks the words used.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';
import { MEDIA_DIR } from './media.mjs';
import { recall } from './learn.mjs';
import TYPES from '../src/lib/fashion-types.json' with { type: 'json' };

export { TYPES };
// Every type of every category, to suggest what a photo shows before the shop has learned from its own items.
const TYPE_LIST = Object.entries(TYPES).flatMap(([category, types]) => types.map((type) => ({ category, type })));

const MODEL = 'Xenova/mobileclip_s0';

// What the photo is compared with. Fashion wins unless something else clearly looks more like it.
const FASHION = [
  'clothing', 'a t-shirt', 'a shirt', 'a blouse', 'a dress', 'a skirt', 'trousers', 'jeans', 'shorts', 'a jacket', 'a coat',
  'a suit', 'a sweater', 'a hoodie', 'traditional african fabric clothing', 'shoes', 'sneakers', 'boots', 'sandals', 'high heels',
  'a handbag', 'a backpack', 'a hat', 'a cap', 'sunglasses', 'glasses', 'a watch', 'jewelry', 'a necklace', 'earrings', 'a belt',
  'a scarf', 'a tie', 'socks', 'a person wearing clothes', 'a fashion model',
  // Beauty & Hair, Underwear & Sleepwear (since December 2026).
  'a wig', 'hair extensions', 'braided hair', 'lipstick', 'makeup', 'cosmetics', 'nail polish', 'a perfume bottle',
  'skincare products', 'underwear', 'a bra', 'lingerie', 'pajamas', 'a bracelet', 'a ring',
];
const OTHER = [
  'a mobile phone', 'a smartphone', 'a laptop computer', 'a television', 'a car', 'a motorcycle', 'a bicycle', 'food', 'a meal',
  'fruit and vegetables', 'furniture', 'a sofa', 'a bed', 'a house', 'a building', 'land', 'an animal', 'a dog', 'a cat', 'a cow',
  'a goat', 'a chicken', 'a kitchen appliance', 'a refrigerator', 'a toy', 'a book', 'a document', 'a drink bottle', 'electronics',
  'a phone charger', 'headphones', 'tools', 'a plant', 'medicine', 'money', 'a weapon', 'a screenshot of text',
];
// Share of the AI's belief that must go to fashion for a photo to be accepted.
const MIN_FASHION = 0.35;

let models = null;
function load() {
  if (!models) {
    models = (async () => {
      const [processor, vision, tokenizer, text] = await Promise.all([
        AutoProcessor.from_pretrained(MODEL),
        CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' }),
        AutoTokenizer.from_pretrained(MODEL),
        CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' }),
      ]);
      const embed = async (phrases) => (await text(tokenizer(phrases.map((l) => `a photo of ${l}`), { padding: 'max_length', truncation: true }))).text_embeds.normalize().tolist();
      const labels = await embed([...FASHION, ...OTHER]);
      const typeLabels = await embed(TYPE_LIST.map((t) => t.type.toLowerCase()));
      return { processor, vision, labels, typeLabels };
    })();
    models.catch((error) => {
      console.error('Fashion check unavailable:', error.message);
      models = null;
    });
  }
  return models;
}

/** Starts loading the model when the server starts, so the first listing isn't slow. */
export function warmUpFashionCheck() {
  load().catch(() => {});
}

function imageBytes(image) {
  if (image.startsWith('/media/')) return readFileSync(join(MEDIA_DIR, image.slice('/media/'.length)));
  const match = /^data:[^;,]+;base64,(.*)$/s.exec(image);
  if (match) return Buffer.from(match[1], 'base64');
  throw new Error('Unsupported image.');
}

/**
 * Looks at a product photo. Returns its AI fingerprint (used for search, so the stored one is the server's own)
 * and whether it shows a fashion item, with what it looks like most.
 */
export async function checkPhoto(image, excludeId = null) {
  const { processor, vision, labels, typeLabels } = await load();
  // Square on white, like the app does, so nothing is cropped off.
  const { data, info } = await sharp(imageBytes(image))
    .flatten({ background: '#ffffff' })
    .resize(256, 256, { fit: 'contain', background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
  const { image_embeds } = await vision(await processor(raw));
  const embedding = Array.from(image_embeds.normalize().data).map((v) => Math.round(v * 1e5) / 1e5);

  const scores = labels.map((l) => 100 * l.reduce((sum, v, i) => sum + v * embedding[i], 0));
  const top = Math.max(...scores);
  const weights = scores.map((s) => Math.exp(s - top));
  const total = weights.reduce((a, b) => a + b, 0);
  const fashion = weights.slice(0, FASHION.length).reduce((a, b) => a + b, 0) / total;
  const best = scores.indexOf(top);
  let looksLike = best < FASHION.length ? FASHION[best] : OTHER[best - FASHION.length];
  let isFashion = fashion >= MIN_FASHION;

  // What the shop has learned: photos like ones removed after review are refused, photos like
  // items already accepted (listed, or put back after review) are allowed.
  const memory = recall(embedding, excludeId);
  if (memory.refused >= 0.92) {
    isFashion = false;
    looksLike = 'an outfit removed from Saligue before';
  } else if (!isFashion && memory.allowed >= 0.9) {
    isFashion = true;
  }

  // Category and type: from the most similar items in the shop when there are enough, otherwise from the AI alone.
  let suggestion = memory.suggestion;
  if (!suggestion?.type) {
    const typeScores = typeLabels.map((l) => l.reduce((sum, v, i) => sum + v * embedding[i], 0));
    const guess = TYPE_LIST[typeScores.indexOf(Math.max(...typeScores))];
    suggestion = suggestion?.category ? { ...suggestion, type: TYPES[suggestion.category].find((t) => t === guess.type) ?? null } : { ...guess, from: 0 };
  }
  return { embedding, fashion: isFashion, confidence: Math.round(fashion * 100) / 100, looksLike, suggestion, learnedFrom: memory.suggestion?.from ?? 0 };
}

// Words that clearly mean a listing isn't fashion (checked as whole words in the name and description).
const NOT_FASHION_WORDS = [
  'iphone', 'samsung galaxy', 'smartphone', 'laptop', 'macbook', 'computer', 'television', 'tv', 'playstation', 'xbox',
  'car', 'toyota', 'motorcycle', 'moto', 'bicycle', 'house', 'apartment', 'land', 'plot', 'for rent', 'rental',
  'fridge', 'refrigerator', 'sofa', 'mattress', 'furniture', 'cooker', 'gas cylinder', 'rice', 'beans', 'flour', 'sugar',
  'chicken', 'goat', 'cow', 'pig', 'puppy', 'cement', 'airtime', 'loan', 'crypto', 'bitcoin', 'medicine', 'drugs', 'gun',
];
const WORD_PATTERN = new RegExp(`\\b(${NOT_FASHION_WORDS.map((w) => w.replace(/\s+/g, '\\s+')).join('|')})\\b`, 'i');

/** The first non-fashion word found in the text, if any. */
export function notFashionWord(...texts) {
  return WORD_PATTERN.exec(texts.filter(Boolean).join(' '))?.[1]?.toLowerCase() ?? null;
}
