/**
 * Random RFC 4122 version 4 key. The submission id travels with the retry, so
 * the server can replace the row in place instead of appending a duplicate.
 */
export function createSubmissionKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
