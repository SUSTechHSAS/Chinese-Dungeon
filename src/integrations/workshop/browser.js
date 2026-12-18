import {
  showWorkshopBrowserWithRuntime,
  hideWorkshopBrowserWithRuntime,
} from '../../application/workshop-browser.js';
import { sanitizeWorkshopHtml } from '../../features/workshop/html-sanitization.js';

/**
 * integrations/workshop/browser
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/workshop/browser';

export function install($game) {
  // Original statement 893, HTML line 55796
  $game.defineFunction('净化HTML', function 净化HTML(文本) {
    return sanitizeWorkshopHtml(文本);
  });

  // Original statement 894, HTML line 55805
  $game.defineFunction('显示创意关卡浏览器', function 显示创意关卡浏览器() {
    return showWorkshopBrowserWithRuntime($game);
  });

  // Original statement 895, HTML line 55856
  $game.defineFunction('隐藏创意关卡浏览器', function 隐藏创意关卡浏览器() {
    return hideWorkshopBrowserWithRuntime($game);
  });
}
