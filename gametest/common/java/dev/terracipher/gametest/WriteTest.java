package dev.terracipher.gametest;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

import com.mojang.blaze3d.platform.InputConstants;

import net.minecraft.client.gui.screens.worldselection.WorldCreationUiState;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.storage.LevelResource;

import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

/**
 * Runs inside the real Minecraft client. It installs a data pack made by the Terracipher site,
 * runs its function while looking each of the four ways, then reads the blocks back from the
 * world and checks they spell the expected turns, starting two blocks in front of the player.
 * A screenshot from above shows what a player would see.
 */
@SuppressWarnings("UnstableApiUsage")
public class WriteTest implements FabricClientGameTest {
	private static final int Y = 150;
	/** Clockwise from north, like the site: north, east, south, west. */
	private static final int[][] STEP = {{0, -1}, {1, 0}, {0, 1}, {-1, 0}};

	@Override
	public void runTest(ClientGameTestContext context) {
		Path pack = Path.of(env("TC_DATAPACK")).toAbsolutePath();
		String function = env("TC_FUNCTION");
		String expected = env("TC_TURNS");
		log("Minecraft " + GameImpl.VERSION + ", data pack " + pack.getFileName() + ", expecting " + expected);

		try (TestSingleplayerContext world = context.worldBuilder()
				.adjustSettings(creator -> creator.setGameMode(WorldCreationUiState.SelectedGameMode.CREATIVE))
				.create()) {
			context.getInput().resizeWindow(1280, 720);
			var server = world.getServer();
			server.runOnServer(s -> {
				Path dir = s.getWorldPath(LevelResource.DATAPACK_DIR);
				try {
					Files.createDirectories(dir);
					Files.copy(pack, dir.resolve(pack.getFileName().toString()), StandardCopyOption.REPLACE_EXISTING);
				} catch (IOException e) {
					throw new UncheckedIOException(e);
				}
			});
			server.runCommand("reload");
			context.waitTicks(40);
			String id = "file/" + pack.getFileName();
			boolean enabled = server.computeOnServer(s -> s.getPackRepository().getSelectedIds().contains(id));
			if (!enabled) {
				String why = server.computeOnServer(s -> {
					var p = s.getPackRepository().getPack(id);
					return p == null ? "not found, available " + s.getPackRepository().getAvailableIds() : "found but " + p.getCompatibility();
				});
				throw new AssertionError("The data pack was not enabled after /reload: " + why);
			}
			log("data pack enabled");

			String[] ways = {"north", "east", "south", "west"};
			float[] yaw = {180, -90, 0, 90};
			for (int dir : new int[] {0, 2, 3, 1}) { // east last, for the screenshot
				clear(server);
				server.runCommand("tp @a 0.5 %d 0.5 %s 20".formatted(Y, yaw[dir]));
				context.waitTicks(5);
				server.runCommand("execute as @p at @p run function terracipher:" + function);
				context.waitTicks(5);
				final int d = dir;
				String read = server.computeOnServer(s -> read(s.overworld(), d));
				log("looking " + ways[dir] + ": read " + read);
				if (!expected.equals(read)) {
					throw new AssertionError("Looking " + ways[dir] + " the world says " + read + " but the site says " + expected);
				}
			}
			log("PASS: the message reads the same in all four directions");

			// A view from above, north up, like the page shows it.
			server.runCommand("time set noon");
			server.runCommand("weather clear");
			// Invisible barrier blocks to stand on, so the camera stays up.
			server.runCommand("setblock 14 %d 1 minecraft:barrier".formatted(Y + 9));
			server.runCommand("setblock -3 %d 1 minecraft:barrier".formatted(Y + 2));
			server.runCommand("tp @a 14.5 %d 1.5 180 90".formatted(Y + 10));
			GameImpl.waitForChunks(world);
			context.getInput().pressKey(InputConstants.KEY_F1);
			context.waitTicks(30);
			context.takeScreenshot("message-from-above");
			server.runCommand("tp @a -2.5 %d 1.5 -90 32".formatted(Y + 3));
			context.waitTicks(30);
			context.takeScreenshot("message-up-close");
		}
	}

	private static void clear(net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext server) {
		server.runCommand("fill -36 %d -36 36 %d 36 minecraft:air".formatted(Y, Y + 3));
		server.runCommand("fill -36 %d -36 36 %d 36 minecraft:grass_block".formatted(Y - 1, Y - 1));
		server.runCommand("fill -36 %d -36 36 %d 36 minecraft:dirt".formatted(Y - 2, Y - 2));
	}

	/**
	 * Reads words from the ground the way a player would: from two blocks in front, along the
	 * reading direction, one line after another to the right. Each word becomes its turns from
	 * its key block, written as digits; words are separated by spaces.
	 */
	private static String read(ServerLevel level, int dir) {
		int[] f = STEP[dir];
		int[] r = STEP[(dir + 1) % 4];
		List<String> words = new ArrayList<>();
		for (int row = 0; row < 40; row += 2) {
			List<String> found = new ArrayList<>();
			StringBuilder word = new StringBuilder();
			int key = -1;
			for (int along = 2; along < 36; along++) {
				BlockPos pos = new BlockPos(f[0] * along + r[0] * row, Y - 1, f[1] * along + r[1] * row);
				BlockState state = level.getBlockState(pos);
				if (BuiltInRegistries.BLOCK.getKey(state.getBlock()).getPath().equals("magenta_glazed_terracotta")) {
					int arrow = arrow(state);
					if (key < 0) {
						key = arrow;
						if (key != dir) {
							throw new AssertionError("A key block at " + pos + " points " + key + ", not the reading direction " + dir);
						}
					}
					word.append(Math.floorMod(arrow - key, 4));
				} else if (key >= 0) {
					found.add(word.toString());
					word.setLength(0);
					key = -1;
				}
			}
			if (key >= 0) {
				found.add(word.toString());
			}
			if (found.isEmpty()) {
				break;
			}
			words.addAll(found);
		}
		return String.join(" ", words);
	}

	/** The way the arrow on the block points: opposite to its "facing" state. 0 north, 1 east, 2 south, 3 west. */
	private static int arrow(BlockState state) {
		Direction facing = state.getValue(BlockStateProperties.HORIZONTAL_FACING).getOpposite();
		return switch (facing) {
			case NORTH -> 0;
			case EAST -> 1;
			case SOUTH -> 2;
			case WEST -> 3;
			default -> throw new AssertionError(facing);
		};
	}

	private static String env(String name) {
		String value = System.getenv(name);
		if (value == null || value.isBlank()) {
			throw new AssertionError("Set " + name);
		}
		return value;
	}

	private static void log(String message) {
		System.out.println("[Terracipher test] " + message);
	}
}
