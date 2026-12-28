import { buffersOf, runJob, type Job } from './jobs';

onmessage = (e: MessageEvent<Job>) => {
  const d = runJob(e.data);
  postMessage(d, { transfer: buffersOf(d) as Transferable[] });
};
