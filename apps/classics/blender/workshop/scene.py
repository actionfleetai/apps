"""The one Blender scene everything is made and drawn in."""
import contextlib
import os
import sys

import bpy

# Empties the scene, once, before anything is made.
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


@contextlib.contextmanager
def stage(*things):
    """Puts things in the scene for as long as it takes. Shapes are kept out of it
    otherwise, so a picture shows only what it was given."""
    where = scene.collection.objects
    new = [thing for thing in things if thing.name not in where]
    names = [thing.name for thing in new]
    for thing in new:
        where.link(thing)
    try:
        bpy.context.view_layer.update()
        yield bpy.context.evaluated_depsgraph_get()
    finally:
        # By name: what was joined to another thing is gone.
        for name in names:
            if name in where:
                where.unlink(where[name])


@contextlib.contextmanager
def quiet():
    """Blender says a line for every step it takes: nobody needs them."""
    sys.stdout.flush()
    kept, nowhere = [os.dup(1), os.dup(2)], os.open(os.devnull, os.O_WRONLY)
    os.dup2(nowhere, 1)
    os.dup2(nowhere, 2)
    try:
        yield
    finally:
        for n, was in enumerate(kept, 1):
            os.dup2(was, n)
            os.close(was)
        os.close(nowhere)
