import type {Application} from './application.js';
import type {Policy} from './policy.js';

export const workspacePolicy:Policy|undefined = undefined;
export function mountWorkspaceTools(_getApp:()=>Application, _onChanged:()=>Promise<void>) {}
