import {expect,it} from "vitest";
import {bearing,photoSun,sunPosition} from "./Valley";

it("puts the photographed sun where the scene's light is, so real and drawn shadows agree",()=>{
 const [x,y,z]=sunPosition;
 const light=(Math.atan2(z,x)*180/Math.PI+360)%360;
 expect(Math.abs(bearing(photoSun.across)-light)).toBeLessThan(1);
 expect(Math.abs(Math.atan2(y,Math.hypot(x,z))*180/Math.PI-photoSun.up)).toBeLessThan(1);
});
