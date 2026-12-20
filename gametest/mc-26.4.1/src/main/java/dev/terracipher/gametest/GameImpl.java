package dev.terracipher.gametest;

import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

/** The calls that differ in Minecraft 26.x. */
final class GameImpl {
	static final String VERSION = "26.4.1";

	static void waitForChunks(TestSingleplayerContext world) {
		world.getConnection().waitForChunksRender();
	}

	private GameImpl() {
	}
}
