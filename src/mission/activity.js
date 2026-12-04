export const missionActivity = 'missionspacex:activity';

export function reportActivity(target, type, context = {}) {
  target.dispatchEvent(new CustomEvent(missionActivity, { bubbles: true, detail: { ...context, type } }));
}
