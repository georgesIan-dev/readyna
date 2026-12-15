// Plain-language reason a member's GitLab activity is missing.
export function gitlabProblem(member) {
    if (member?.error === 'not found') return 'Not found on GitLab';
    if (member?.error === 'data server down') return 'Data server is down';
    return "GitLab didn't answer";
}
