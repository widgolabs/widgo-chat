/** True when a computed `transition-duration` list has nothing to wait for. */
export const isZeroDuration = (duration: string): boolean => !(Number.parseFloat(duration) > 0);
