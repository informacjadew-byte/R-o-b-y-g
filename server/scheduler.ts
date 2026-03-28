import cron from 'node-cron';
import { checkAndSendScheduledEmails } from './emailService';

let schedulerStarted = false;

export function startScheduler() {
  if (schedulerStarted) {
    console.log('[Scheduler] Already started');
    return;
  }

  // Run every minute to check if any emails need to be sent
  cron.schedule('* * * * *', async () => {
    try {
      await checkAndSendScheduledEmails();
    } catch (error) {
      console.error('[Scheduler] Error in cron job:', error);
    }
  });

  schedulerStarted = true;
  console.log('[Scheduler] Started - checking every minute for scheduled emails');
}

export function stopScheduler() {
  // cron.getTasks() returns all scheduled tasks
  cron.getTasks().forEach(task => task.stop());
  schedulerStarted = false;
  console.log('[Scheduler] Stopped');
}
