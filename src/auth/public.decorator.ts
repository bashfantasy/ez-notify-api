import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_INTERNAL_KEY = 'isInternal';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const InternalOnly = () => SetMetadata(IS_INTERNAL_KEY, true);
