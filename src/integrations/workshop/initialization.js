import { initializeWorkshopWithRuntime } from '../../application/workshop-initialization.js';

/** integrations/workshop/initialization: injected runtime module. */
export const id = 'integrations/workshop/initialization';

function createWorkshopClient(window) {
  const supabaseUrl = 'https://xazugujttgmudrtfvwrg.supabase.co';
  const supabaseKey =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhhenVndWp0dGdtdWRydGZ2d3JnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTI2NzIyNjksImV4cCI6MjA2ODI0ODI2OX0.ycWl0bdX0heyFTm4BJCL-1YpSYZI9uIiDzYwE5rivi4';
  return window.supabase.createClient(supabaseUrl, supabaseKey);
}

export function install($game) {
  // Original statement 3, HTML line 5877
  $game.defineFunction('初始化创意工坊', async function 初始化创意工坊() {
    return initializeWorkshopWithRuntime($game, (window) => createWorkshopClient(window));
  });
}
