// Shared by the field atlas reader and the native-rig authoring fixture.
export const fieldRigActions = {
  eat: 'consume',
  drink: 'consume',
  wash: 'wash',
  build: 'construct',
  craft: 'craft',
  tend: 'tend',
  work: 'work',
  talk: 'talk',
  care: 'care',
  teach: 'teach',
} as const;

export const fieldRigActionClips = [...new Set(Object.values(fieldRigActions))];
export type FieldRigActionPose = keyof typeof fieldRigActions;
