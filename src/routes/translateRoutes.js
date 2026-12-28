import express from 'express'
import { translateBatch } from '../controllers/translateController.js'

const router = express.Router()

router.post('/', translateBatch)

export default router
