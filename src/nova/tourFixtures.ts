/**
 * HUMANOVA tour fixtures — 9 exhibition destinations.
 *
 * These are REPLACEABLE TEST FIXTURES. Final narration scripts, coordinates,
 * and choice content will be provided by the owner. Do not treat this as
 * permanent content.
 *
 * Destinations:
 * 1. Welcome Hall
 * 2. Adaptive Living
 * 3. Courage Pavilion
 * 4. Sensory Sanctuary
 * 5. Discovery Gateway
 * 6. Rebuild Tomorrow
 * 7. Life Without Barriers
 * 8. The Possibility Lab
 * 9. Closing experience
 */

import type { TourChoice, TourDestination } from './novaTypes';

const welcomeSubtitles = [
  { text: "Welcome to HUMANOVA. I'm NOVA, your guide through human possibilities.", start: 0, end: 5 },
  { text: "Here, the world adapts to people — not the other way around.", start: 5, end: 9 },
];

const adaptiveLivingSubtitles = [
  { text: "Adaptive Living: environments designed for every body.", start: 0, end: 4 },
  { text: "Step-free paths, adjustable heights, and intuitive controls throughout.", start: 4, end: 8 },
];

const couragePavilionSubtitles = [
  { text: "The Courage Pavilion celebrates resilience and adaptation.", start: 0, end: 4 },
  { text: "Stories of people who reshaped their world to fit their needs.", start: 4, end: 8 },
];

const sensorySanctuarySubtitles = [
  { text: "The Sensory Sanctuary: calm, predictable, and soothing.", start: 0, end: 4 },
  { text: "Dimmable lighting, muted colours, and minimal background noise.", start: 4, end: 8 },
];

const discoveryGatewaySubtitles = [
  { text: "Discovery Gateway: where assistive technology meets daily life.", start: 0, end: 4 },
  { text: "Tools that extend human capability with dignity and choice.", start: 4, end: 8 },
];

const rebuildTomorrowSubtitles = [
  { text: "Rebuild Tomorrow: communities reconstructed for inclusion.", start: 0, end: 4 },
  { text: "Neighbourhoods where everyone belongs, by design.", start: 4, end: 8 },
];

const lifeWithoutBarriersSubtitles = [
  { text: "Life Without Barriers: a world without physical or social obstacles.", start: 0, end: 4 },
  { text: "Where access is not an afterthought — it is the foundation.", start: 4, end: 8 },
];

const possibilityLabSubtitles = [
  { text: "The Possibility Lab: imagine what could be.", start: 0, end: 4 },
  { text: "Prototype your own accessible environment here.", start: 4, end: 8 },
];

const closingSubtitles = [
  { text: "Thank you for visiting HUMANOVA.", start: 0, end: 3 },
  { text: "The world can adapt to people. You have seen how.", start: 3, end: 7 },
];

const openExampleChoice: TourChoice = {
  id: 'open-example',
  label: 'Explore an Example',
  action: 'open-example',
  exampleId: 'crystal-kingdom',
};

const openAIWorldStudioChoice: TourChoice = {
  id: 'open-ai-world-studio',
  label: 'Create Your Own',
  action: 'open-ai-world-studio',
  prompt: 'An accessible public space with step-free paths and tactile signage',
};

const returnTourChoice: TourChoice = {
  id: 'return-tour',
  label: 'Return to Tour',
  action: 'return-tour',
};

export const TOUR_DESTINATIONS: readonly TourDestination[] = [
  {
    id: 'welcome-hall',
    label: 'Welcome Hall',
    position: [0, 0, 0],
    cameraPosition: [8, 6, 10],
    cameraTarget: [0, 2, 0],
    arrivalAnimation: 'welcome',
    narration: "Welcome to HUMANOVA. I'm NOVA, your guide through human possibilities. Here, the world adapts to people — not the other way around.",
    subtitles: welcomeSubtitles,
    choices: [openExampleChoice, openAIWorldStudioChoice],
    autoAdvanceAfter: 10,
  },
  {
    id: 'adaptive-living',
    label: 'Adaptive Living',
    position: [12, 0, 0],
    cameraPosition: [18, 6, 4],
    cameraTarget: [12, 2, 0],
    arrivalAnimation: 'explain',
    narration: "Adaptive Living: environments designed for every body. Step-free paths, adjustable heights, and intuitive controls throughout.",
    subtitles: adaptiveLivingSubtitles,
    choices: [openExampleChoice, openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'courage-pavilion',
    label: 'Courage Pavilion',
    position: [24, 0, 0],
    cameraPosition: [30, 6, 2],
    cameraTarget: [24, 2, 0],
    arrivalAnimation: 'explain',
    narration: "The Courage Pavilion celebrates resilience and adaptation. Stories of people who reshaped their world to fit their needs.",
    subtitles: couragePavilionSubtitles,
    choices: [openExampleChoice, openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'sensory-sanctuary',
    label: 'Sensory Sanctuary',
    position: [36, 0, 0],
    cameraPosition: [40, 6, 6],
    cameraTarget: [36, 2, 0],
    arrivalAnimation: 'wait',
    narration: "The Sensory Sanctuary: calm, predictable, and soothing. Dimmable lighting, muted colours, and minimal background noise.",
    subtitles: sensorySanctuarySubtitles,
    choices: [openExampleChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'discovery-gateway',
    label: 'Discovery Gateway',
    position: [48, 0, 0],
    cameraPosition: [54, 6, 2],
    cameraTarget: [48, 2, 0],
    arrivalAnimation: 'explain',
    narration: "Discovery Gateway: where assistive technology meets daily life. Tools that extend human capability with dignity and choice.",
    subtitles: discoveryGatewaySubtitles,
    choices: [openExampleChoice, openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'rebuild-tomorrow',
    label: 'Rebuild Tomorrow',
    position: [60, 0, 0],
    cameraPosition: [66, 6, 4],
    cameraTarget: [60, 2, 0],
    arrivalAnimation: 'point',
    narration: "Rebuild Tomorrow: communities reconstructed for inclusion. Neighbourhoods where everyone belongs, by design.",
    subtitles: rebuildTomorrowSubtitles,
    choices: [openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'life-without-barriers',
    label: 'Life Without Barriers',
    position: [72, 0, 0],
    cameraPosition: [78, 6, 2],
    cameraTarget: [72, 2, 0],
    arrivalAnimation: 'explain',
    narration: "Life Without Barriers: a world without physical or social obstacles. Where access is not an afterthought — it is the foundation.",
    subtitles: lifeWithoutBarriersSubtitles,
    choices: [openExampleChoice, openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'possibility-lab',
    label: 'The Possibility Lab',
    position: [84, 0, 0],
    cameraPosition: [90, 6, 6],
    cameraTarget: [84, 2, 0],
    arrivalAnimation: 'point',
    narration: "The Possibility Lab: imagine what could be. Prototype your own accessible environment here.",
    subtitles: possibilityLabSubtitles,
    choices: [openAIWorldStudioChoice],
    autoAdvanceAfter: 8,
  },
  {
    id: 'closing-experience',
    label: 'Closing experience',
    position: [96, 0, 0],
    cameraPosition: [102, 6, 4],
    cameraTarget: [96, 2, 0],
    arrivalAnimation: 'welcome',
    narration: "Thank you for visiting HUMANOVA. The world can adapt to people. You have seen how.",
    subtitles: closingSubtitles,
    choices: [returnTourChoice],
    autoAdvanceAfter: 10,
  },
];

export const TOUR_START_DESTINATION_ID = 'welcome-hall';
