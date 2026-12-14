import { createGroupPlugin } from '../lib/group.js'

export const inject = ['skills']
export const apply = createGroupPlugin('dotnet-template-engine')
