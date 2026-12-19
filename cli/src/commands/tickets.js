import { jiraReady, readCredentials } from '../services/credentials.js';
import { fetchTicket, listAssignedTickets } from '../services/jiraClient.js';

export async function ticketsCommand(ticketId) {
  const credentials = await readCredentials();
  if (!jiraReady(credentials)) {
    throw new Error('Jira is not configured. Run ch init.');
  }

  if (ticketId) {
    const ticket = await fetchTicket(credentials, ticketId);
    console.log(`\n${ticket.key}  ${ticket.title}`);
    console.log(`Status   : ${ticket.status || '(unknown)'}`);
    console.log(`Assignee : ${ticket.assignee || '(unassigned)'}`);
    console.log('\nDescription');
    console.log('-----------');
    console.log(ticket.description || '(no description)');
    return;
  }

  const tickets = await listAssignedTickets(credentials);
  if (tickets.length === 0) {
    console.log('No open tickets are assigned to you.');
    return;
  }
  console.log('\nAssigned tickets');
  console.log('----------------');
  for (const ticket of tickets) {
    console.log(`${ticket.key}  [${ticket.status || 'open'}]  ${ticket.title}`);
  }
}
