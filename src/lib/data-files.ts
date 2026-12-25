import areasFile from '@data/areas.json';
import projectsFile from '@data/projects.json';
import type { Area, Project } from './types';
export const areas = areasFile as unknown as Area[];
export const projects = projectsFile as unknown as Project[];
