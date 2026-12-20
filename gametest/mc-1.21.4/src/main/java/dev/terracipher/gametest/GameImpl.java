package dev.terracipher.gametest;

import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

/** The calls that differ in Minecraft 1.21.4. */
final class GameImpl {
	static final String VERSION = "1.21.4";

	static void waitForChunks(TestSingleplayerContext world) {
		world.getClientWorld().waitForChunksRender();
	}

	private GameImpl() {
	}
}
