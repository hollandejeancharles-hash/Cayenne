// Réglages de rendu. Le navigateur peut être imposé par la variable CHROME_PATH
// (utile là où Remotion ne peut pas télécharger le sien).
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
Config.setCrf(21);
Config.setPixelFormat('yuv420p');
Config.setOverwriteOutput(true);
if (process.env.CHROME_PATH) Config.setBrowserExecutable(process.env.CHROME_PATH);
