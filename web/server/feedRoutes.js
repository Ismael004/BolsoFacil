import { HttpError } from './httpHelpers.js';

function serializePost(post, state, currentUserId) {
  const usersById = new Map(state.users.map((u) => [u.id, u]));
  const author = usersById.get(post.userId);
  const family = post.familyId ? state.families.find((f) => f.id === post.familyId) : null;

  return {
    id: post.id,
    userId: post.userId,
    author: {
      id: author?.id || post.userId,
      name: author?.name || 'Usuário',
      username: author?.username || 'usuario',
      avatarColor: author?.avatarColor || '#11C76F',
      bio: author?.bio || '',
    },
    family: family ? { id: family.id, name: family.name } : null,
    visibility: post.visibility,
    title: post.title,
    caption: post.caption || '',
    categoryName: post.categoryName || 'Gastos',
    categoryIcon: post.categoryIcon || 'SHOPPING_BAG',
    categoryColor: post.categoryColor || '#11C76F',
    isEssential: Boolean(post.isEssential),
    showAmount: Boolean(post.showAmount),
    // PRIVACY GUARANTEE: never serialize amountCents when showAmount is false!
    amountCents: post.showAmount ? post.amountCents : null,
    imageUrl: post.imageFileName ? `/uploads/${post.imageFileName}` : null,
    likeCount: post.likes.length,
    likedByMe: post.likes.includes(currentUserId),
    isMine: post.userId === currentUserId,
    comments: post.comments.map((c) => {
      const commenter = usersById.get(c.userId);
      return {
        id: c.id,
        userId: c.userId,
        text: c.text,
        createdAt: c.createdAt,
        canDelete: c.userId === currentUserId || post.userId === currentUserId,
        author: {
          name: commenter?.name || 'Usuário',
          username: commenter?.username || 'usuario',
          avatarColor: commenter?.avatarColor || '#64748B',
        },
      };
    }),
    createdAt: post.createdAt,
  };
}

export function handleFeedRoutes({ method, pathname, searchParams, body, user, store }) {
  if (!user) return undefined;
  const { state } = store;

  const myFamilyIds = new Set(
    state.families
      .filter((f) => f.members.some((m) => m.userId === user.id))
      .map((f) => f.id)
  );

  // GET /api/feed
  if (method === 'GET' && pathname === '/api/feed') {
    const scope = searchParams.get('scope') || 'ALL';
    const filterFamilyId = searchParams.get('familyId')
      ? Number(searchParams.get('familyId'))
      : null;

    const visible = state.feedPosts
      .filter((post) => {
        if (post.visibility === 'FAMILY') {
          if (!post.familyId || !myFamilyIds.has(post.familyId)) return false;
        }
        if (scope === 'FAMILY') {
          if (filterFamilyId) return post.familyId === filterFamilyId;
          return post.familyId && myFamilyIds.has(post.familyId);
        }
        if (scope === 'MINE') {
          return post.userId === user.id;
        }
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    return {
      posts: visible.map((p) => serializePost(p, state, user.id)),
    };
  }

  // POST /api/feed (Create Instagram-style expense post WITHOUT obligation to show amount)
  if (method === 'POST' && pathname === '/api/feed') {
    let title = String(body.title || '').trim();
    let caption = String(body.caption || '').trim();
    let categoryName = String(body.categoryName || 'Compras').trim();
    let categoryIcon = String(body.categoryIcon || 'SHOPPING_BAG');
    let categoryColor = String(body.categoryColor || '#11C76F');
    let isEssential = Boolean(body.isEssential);
    let amountCents = body.amountCents !== undefined && body.amountCents !== null
      ? Math.round(Number(body.amountCents))
      : null;
    let imageFileName = null;

    // If linked to an existing personal transaction, prefill safely
    if (body.transactionId) {
      const tx = state.transactions.find(
        (t) => t.id === Number(body.transactionId) && t.userId === user.id
      );
      if (tx) {
        const cat = state.categories.find((c) => c.id === tx.categoryId);
        if (!title) title = tx.title;
        if (!body.categoryName && cat) {
          categoryName = cat.name;
          categoryIcon = cat.iconKey;
          categoryColor = cat.cssColor;
          isEssential = Boolean(cat.isEssential);
        }
        if (amountCents === null) amountCents = tx.amountCents;
        if (!body.imageDataUrl && tx.receiptFileName && body.reuseReceiptImage) {
          imageFileName = tx.receiptFileName;
        }
      }
    }

    if (!title) {
      throw new HttpError(400, 'Conte o que você comprou ou pagou para publicar no Feed.');
    }

    if (body.imageDataUrl) {
      imageFileName = store.saveImageBase64(body.imageDataUrl, 'feed');
    }

    // Default showAmount is FALSE — user has zero obligation to reveal how much they spent!
    const showAmount = Boolean(body.showAmount) && amountCents !== null && amountCents > 0;

    let visibility = body.visibility === 'FAMILY' ? 'FAMILY' : 'PUBLIC';
    let familyId = body.familyId ? Number(body.familyId) : null;
    if (visibility === 'FAMILY') {
      if (!familyId || !myFamilyIds.has(familyId)) {
        const firstFam = Array.from(myFamilyIds)[0] || null;
        if (!firstFam) {
          visibility = 'PUBLIC';
          familyId = null;
        } else {
          familyId = firstFam;
        }
      }
    }

    const post = {
      id: store.nextId(),
      userId: user.id,
      familyId,
      visibility,
      transactionId: body.transactionId ? Number(body.transactionId) : null,
      title,
      caption,
      categoryName,
      categoryIcon,
      categoryColor,
      isEssential,
      showAmount,
      amountCents: showAmount ? amountCents : null,
      imageFileName,
      likes: [],
      comments: [],
      createdAt: Date.now(),
    };

    state.feedPosts.unshift(post);
    store.persist();
    return { post: serializePost(post, state, user.id) };
  }

  // POST /api/feed/:id/like
  const likeMatch = /^\/api\/feed\/(\d+)\/like$/.exec(pathname);
  if (method === 'POST' && likeMatch) {
    const postId = Number(likeMatch[1]);
    const post = state.feedPosts.find((p) => p.id === postId);
    if (!post) throw new HttpError(404, 'Publicação não encontrada.');
    if (post.visibility === 'FAMILY' && (!post.familyId || !myFamilyIds.has(post.familyId))) {
      throw new HttpError(403, 'Sem acesso a esta publicação.');
    }

    const idx = post.likes.indexOf(user.id);
    if (idx === -1) {
      post.likes.push(user.id);
      if (post.userId !== user.id) {
        store.addNotification({
          userId: post.userId,
          type: 'FEED_LIKE',
          title: 'Nova curtida no seu post!',
          message: `@${user.username} curtiu "${post.title}".`,
          linkTab: 'feed',
        });
      }
    } else {
      post.likes.splice(idx, 1);
    }
    store.persist();
    return { post: serializePost(post, state, user.id) };
  }

  // POST /api/feed/:id/comments
  const commentMatch = /^\/api\/feed\/(\d+)\/comments$/.exec(pathname);
  if (method === 'POST' && commentMatch) {
    const postId = Number(commentMatch[1]);
    const post = state.feedPosts.find((p) => p.id === postId);
    if (!post) throw new HttpError(404, 'Publicação não encontrada.');
    if (post.visibility === 'FAMILY' && (!post.familyId || !myFamilyIds.has(post.familyId))) {
      throw new HttpError(403, 'Sem acesso a esta publicação.');
    }

    const text = String(body.text || '').trim();
    if (!text) throw new HttpError(400, 'Escreva um comentário.');

    post.comments.push({
      id: store.nextId(),
      userId: user.id,
      text: text.slice(0, 400),
      createdAt: Date.now(),
    });

    if (post.userId !== user.id) {
      store.addNotification({
        userId: post.userId,
        type: 'FEED_COMMENT',
        title: 'Novo comentário no seu post!',
        message: `@${user.username} comentou em "${post.title}": "${text.slice(0, 60)}"`,
        linkTab: 'feed',
      });
    }

    store.persist();
    return { post: serializePost(post, state, user.id) };
  }

  // DELETE /api/feed/:id/comments/:commentId
  const delCommentMatch = /^\/api\/feed\/(\d+)\/comments\/(\d+)$/.exec(pathname);
  if (method === 'DELETE' && delCommentMatch) {
    const postId = Number(delCommentMatch[1]);
    const commentId = Number(delCommentMatch[2]);
    const post = state.feedPosts.find((p) => p.id === postId);
    if (!post) throw new HttpError(404, 'Publicação não encontrada.');
    const idx = post.comments.findIndex((c) => c.id === commentId);
    if (idx === -1) throw new HttpError(404, 'Comentário não encontrado.');
    if (post.comments[idx].userId !== user.id && post.userId !== user.id) {
      throw new HttpError(403, 'Sem permissão para remover este comentário.');
    }
    post.comments.splice(idx, 1);
    store.persist();
    return { post: serializePost(post, state, user.id) };
  }

  // DELETE /api/feed/:id
  const delPostMatch = /^\/api\/feed\/(\d+)$/.exec(pathname);
  if (method === 'DELETE' && delPostMatch) {
    const postId = Number(delPostMatch[1]);
    const idx = state.feedPosts.findIndex((p) => p.id === postId);
    if (idx === -1) throw new HttpError(404, 'Publicação não encontrada.');
    const post = state.feedPosts[idx];
    if (post.userId !== user.id) {
      throw new HttpError(403, 'Você só pode excluir suas próprias publicações.');
    }
    // Only delete file if not shared with a personal transaction
    if (
      post.imageFileName &&
      !state.transactions.some((t) => t.receiptFileName === post.imageFileName)
    ) {
      store.deleteImageFile(post.imageFileName);
    }
    state.feedPosts.splice(idx, 1);
    store.persist();
    return { deletedId: postId };
  }

  return undefined;
}
