import { cfg } from './config.js';

export function requireRead(req, res, next){
  const key = req.headers['x-api-key'];
  if (key === cfg.keys.read || key === cfg.keys.write) return next();
  res.status(401).json({error:'Unauthorized'});
}
export function requireWrite(req, res, next){
  const key = req.headers['x-api-key'];
  if (key === cfg.keys.write) return next();
  res.status(401).json({error:'Unauthorized'});
}
