import { runPetJob, type PetJob } from './pet-arena';

self.onmessage = (e: MessageEvent<PetJob>) => {
  self.postMessage(runPetJob(e.data));
};
