export function countLabel(count:number, noun:"employee"|"project"|"assigned project"|"open assignment"|"department") {
  return count+" "+noun+(count===1?"":"s");
}
