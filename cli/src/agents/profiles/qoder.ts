import { makeProfile } from './make-profile'

// Desktop reads a shared compatibility directory. Its presence alone says
// nothing about whether Qoder is installed, so only select it explicitly.
export const qoderProfile = makeProfile('qoder', 'Qoder Desktop', null, '.agents/skills')

export const qoderIdeProfile = makeProfile('qoder-ide', 'Qoder IDE / CLI', '.qoder/skills', '.qoder/skills')
export const qoderCliProfile = makeProfile('qoder-cli', 'Qoder CLI', '.qoder/skills', '.qoder/skills')
export const qoderCnProfile = makeProfile('qoder-cn', 'Qoder CN IDE / CLI', '.qoder/skills', '.qoder-cn/skills')
